import os
import re
import shutil
import uuid
from datetime import datetime
from typing import List, Optional

import cloudinary
import cloudinary.uploader
from cloudinary.utils import cloudinary_url as cld_url
import httpx
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query
from fastapi.responses import StreamingResponse, FileResponse
from sqlalchemy.orm import Session

from database import get_db
import models, schemas

router = APIRouter(prefix="/api/payments", tags=["payments"])

UPLOAD_DIR = os.path.join(os.path.dirname(__file__), "..", "uploads")
_USE_CLOUDINARY = bool(os.getenv("CLOUDINARY_URL"))


def _build_payment_out(p: models.Payment) -> schemas.PaymentOut:
    return schemas.PaymentOut(
        id=p.id,
        amount=p.amount,
        description=p.description,
        merchant=p.merchant,
        date=p.date,
        category_id=p.category_id,
        category_name=p.category.name if p.category else None,
        category_icon=p.category.icon if p.category else None,
        category_color=p.category.color if p.category else None,
        payment_method_id=p.payment_method_id,
        payment_method_name=p.payment_method.name if p.payment_method else None,
        payment_method_type=p.payment_method.type if p.payment_method else None,
        trip_id=p.trip_id,
        trip_name=p.trip.name if p.trip else None,
        bill_image_path=p.bill_image_path,
        notes=p.notes,
        is_split=p.is_split,
        splits=[
            schemas.SplitOut(
                id=s.id,
                payment_id=s.payment_id,
                person_id=s.person_id,
                person_name=s.person.name,
                person_avatar_color=s.person.avatar_color,
                amount=s.amount,
                is_settled=s.is_settled,
                settled_at=s.settled_at,
                notes=s.notes,
                created_at=s.created_at,
            )
            for s in p.splits
        ],
        created_at=p.created_at,
        updated_at=p.updated_at,
    )


@router.get("", response_model=List[schemas.PaymentOut])
def list_payments(
    skip: int = 0,
    limit: int = 100,
    category_id: Optional[int] = None,
    trip_id: Optional[int] = None,
    payment_method_id: Optional[int] = None,
    is_split: Optional[bool] = None,
    search: Optional[str] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    db: Session = Depends(get_db),
):
    q = db.query(models.Payment)
    if category_id is not None:
        q = q.filter(models.Payment.category_id == category_id)
    if trip_id is not None:
        q = q.filter(models.Payment.trip_id == trip_id)
    if payment_method_id is not None:
        q = q.filter(models.Payment.payment_method_id == payment_method_id)
    if is_split is not None:
        q = q.filter(models.Payment.is_split == is_split)
    if search:
        term = f"%{search}%"
        q = q.filter(
            models.Payment.description.ilike(term) | models.Payment.merchant.ilike(term)
        )
    if date_from:
        q = q.filter(models.Payment.date >= date_from)
    if date_to:
        q = q.filter(models.Payment.date <= date_to)
    payments = q.order_by(models.Payment.date.desc()).offset(skip).limit(limit).all()
    return [_build_payment_out(p) for p in payments]


@router.post("", response_model=schemas.PaymentOut, status_code=201)
def create_payment(body: schemas.PaymentCreate, db: Session = Depends(get_db)):
    splits_data = body.splits or []
    payment = models.Payment(
        amount=body.amount,
        description=body.description,
        merchant=body.merchant,
        date=body.date,
        category_id=body.category_id,
        payment_method_id=body.payment_method_id,
        trip_id=body.trip_id,
        notes=body.notes,
        is_split=body.is_split or len(splits_data) > 0,
    )
    db.add(payment)
    db.flush()

    for s in splits_data:
        split = models.PaymentSplit(
            payment_id=payment.id,
            person_id=s.person_id,
            amount=s.amount,
            notes=s.notes,
        )
        db.add(split)

    db.commit()
    db.refresh(payment)
    return _build_payment_out(payment)


@router.get("/{payment_id}", response_model=schemas.PaymentOut)
def get_payment(payment_id: int, db: Session = Depends(get_db)):
    p = db.query(models.Payment).filter(models.Payment.id == payment_id).first()
    if not p:
        raise HTTPException(404, "Payment not found")
    return _build_payment_out(p)


@router.put("/{payment_id}", response_model=schemas.PaymentOut)
def update_payment(payment_id: int, body: schemas.PaymentUpdate, db: Session = Depends(get_db)):
    p = db.query(models.Payment).filter(models.Payment.id == payment_id).first()
    if not p:
        raise HTTPException(404, "Payment not found")

    update_data = body.model_dump(exclude_none=True)
    splits_data = update_data.pop("splits", None)

    for k, v in update_data.items():
        setattr(p, k, v)

    # Handle trip_id explicitly so it can be cleared by passing null
    if "trip_id" in body.model_fields_set:
        p.trip_id = body.trip_id

    if splits_data is not None:
        for old in p.splits:
            db.delete(old)
        db.flush()
        p.is_split = len(splits_data) > 0
        for s in splits_data:
            split = models.PaymentSplit(
                payment_id=p.id,
                person_id=s["person_id"],
                amount=s["amount"],
                notes=s.get("notes"),
            )
            db.add(split)

    db.commit()
    db.refresh(p)
    return _build_payment_out(p)


@router.delete("/{payment_id}", status_code=204)
def delete_payment(payment_id: int, db: Session = Depends(get_db)):
    p = db.query(models.Payment).filter(models.Payment.id == payment_id).first()
    if not p:
        raise HTTPException(404, "Payment not found")
    if p.bill_image_path:
        _delete_image(p.bill_image_path)
    db.delete(p)
    db.commit()


@router.post("/{payment_id}/image")
async def upload_bill_image(payment_id: int, file: UploadFile = File(...), db: Session = Depends(get_db)):
    p = db.query(models.Payment).filter(models.Payment.id == payment_id).first()
    if not p:
        raise HTTPException(404, "Payment not found")

    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in (".jpg", ".jpeg", ".png", ".webp", ".pdf"):
        raise HTTPException(400, "Unsupported file type")

    # Delete old image before replacing
    if p.bill_image_path:
        _delete_image(p.bill_image_path)

    if _USE_CLOUDINARY:
        if ext == ".pdf":
            # raw resource_type required for PDFs. We embed the extension in the
            # public_id so the Cloudinary URL ends in .pdf — without it the browser
            # cannot detect the content type and downloads the file without an extension.
            result = cloudinary.uploader.upload(
                file.file,
                public_id=f"paytrack/{uuid.uuid4()}.pdf",
                resource_type="raw",
            )
        else:
            result = cloudinary.uploader.upload(
                file.file,
                folder="paytrack",
                resource_type="image",
            )
        image_path = result["secure_url"]
    else:
        filename = f"{uuid.uuid4()}{ext}"
        os.makedirs(UPLOAD_DIR, exist_ok=True)
        dest = os.path.join(UPLOAD_DIR, filename)
        with open(dest, "wb") as f:
            shutil.copyfileobj(file.file, f)
        image_path = filename

    p.bill_image_path = image_path
    db.commit()
    return {"filename": image_path}


_MEDIA_TYPES = {
    ".pdf": "application/pdf",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}


@router.get("/{payment_id}/bill")
async def get_bill(payment_id: int, db: Session = Depends(get_db)):
    """Proxy the bill file so the browser always receives correct headers.

    Cloudinary raw resources can serve with Content-Disposition:attachment which
    forces a download. By fetching through the backend we override the headers,
    guaranteeing Content-Disposition:inline so PDFs open in the browser tab.
    """
    p = db.query(models.Payment).filter(models.Payment.id == payment_id).first()
    if not p or not p.bill_image_path:
        raise HTTPException(404, "No bill attachment")

    path = p.bill_image_path
    ext = os.path.splitext(path.split("?")[0])[1].lower()
    media_type = _MEDIA_TYPES.get(ext, "application/octet-stream")

    if path.startswith("http"):
        # Cloudinary raw resources require authentication. Extract the public_id
        # from the stored URL and use the SDK to build a signed URL so the fetch
        # is authorised with our API secret.
        res_type = "raw" if "/raw/upload/" in path else "image"
        after_upload = path.split("/upload/")[-1]
        public_id = re.sub(r"^v\d+/", "", after_upload)
        if res_type == "image":
            public_id = os.path.splitext(public_id)[0]

        fetch_url, _ = cld_url(public_id, resource_type=res_type, sign_url=True, secure=True)

        async with httpx.AsyncClient(follow_redirects=True, timeout=30) as client:
            resp = await client.get(fetch_url)
        if resp.status_code != 200:
            raise HTTPException(502, f"Storage returned {resp.status_code} for bill")
        return StreamingResponse(
            iter([resp.content]),
            media_type=media_type,
            headers={
                "Content-Disposition": "inline",
                "Cache-Control": "public, max-age=86400",
            },
        )
    else:
        local = os.path.join(UPLOAD_DIR, path)
        if not os.path.exists(local):
            raise HTTPException(404, "File not found")
        return FileResponse(local, media_type=media_type, headers={"Content-Disposition": "inline"})


def _delete_image(path: str) -> None:
    if path.startswith("http"):
        if _USE_CLOUDINARY:
            try:
                res_type = "raw" if "/raw/upload/" in path else "image"
                after_upload = path.split("/upload/")[-1]
                # Strip the version prefix (e.g. "v1748000000/")
                after_upload = re.sub(r"^v\d+/", "", after_upload)
                # For raw resources the extension is part of the public_id;
                # for image resources Cloudinary ignores the extension.
                public_id = after_upload if res_type == "raw" else os.path.splitext(after_upload)[0]
                cloudinary.uploader.destroy(public_id, resource_type=res_type)
            except Exception:
                pass
    else:
        local = os.path.join(UPLOAD_DIR, path)
        if os.path.exists(local):
            os.remove(local)


@router.patch("/{payment_id}/splits/{split_id}", response_model=schemas.SplitOut)
def settle_split(
    payment_id: int,
    split_id: int,
    body: schemas.SplitSettleUpdate,
    db: Session = Depends(get_db),
):
    split = (
        db.query(models.PaymentSplit)
        .filter(
            models.PaymentSplit.id == split_id,
            models.PaymentSplit.payment_id == payment_id,
        )
        .first()
    )
    if not split:
        raise HTTPException(404, "Split not found")
    split.is_settled = body.is_settled
    split.settled_at = datetime.utcnow() if body.is_settled else None
    db.commit()
    db.refresh(split)
    return schemas.SplitOut(
        id=split.id,
        payment_id=split.payment_id,
        person_id=split.person_id,
        person_name=split.person.name,
        person_avatar_color=split.person.avatar_color,
        amount=split.amount,
        is_settled=split.is_settled,
        settled_at=split.settled_at,
        notes=split.notes,
        created_at=split.created_at,
    )
