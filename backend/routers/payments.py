import os
import re
import shutil
import uuid
from datetime import datetime
from typing import List, Optional

import cloudinary
import cloudinary.uploader
import httpx
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query
from fastapi.responses import StreamingResponse, FileResponse
from sqlalchemy.orm import Session

from database import get_db
import models, schemas
from dependencies import get_current_user, get_current_user_from_token_or_query

router = APIRouter(prefix="/api/payments", tags=["payments"])

UPLOAD_DIR = os.path.join(os.path.dirname(__file__), "..", "uploads")
_USE_CLOUDINARY = bool(os.getenv("CLOUDINARY_URL"))


def _build_payment_out(p: models.Payment, current_user_id: Optional[int] = None) -> schemas.PaymentOut:
    paid_by_me = current_user_id is None or p.owner_id == current_user_id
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
        paid_by_me=paid_by_me,
        payer_name=p.owner.display_name if p.owner else None,
        splits=[
            schemas.SplitOut(
                id=s.id,
                payment_id=s.payment_id,
                person_id=s.person_id,
                person_name=s.person.name,
                person_avatar_color=s.person.avatar_color,
                amount=s.amount,
                settled_amount=s.settled_amount or 0.0,
                remaining=round(s.amount - (s.settled_amount or 0.0), 2),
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
    current_user: models.User = Depends(get_current_user),
):
    # If a trip_id filter is requested and the user is a shared member of that
    # trip (not the owner), return ALL payments for that trip rather than just theirs.
    if trip_id is not None:
        trip_obj = db.query(models.Trip).filter(models.Trip.id == trip_id).first()
        if trip_obj:
            is_trip_owner = trip_obj.owner_id == current_user.id
            is_accepted_member = bool(
                db.query(models.TripMember).filter(
                    models.TripMember.trip_id == trip_id,
                    models.TripMember.linked_user_id == current_user.id,
                    models.TripMember.invitation_status == "accepted",
                ).first()
            )
            if is_trip_owner or is_accepted_member:
                q = db.query(models.Payment).filter(models.Payment.trip_id == trip_id)
                payments = q.order_by(models.Payment.date.desc()).offset(skip).limit(limit).all()
                return [_build_payment_out(p, current_user.id) for p in payments]

    q = db.query(models.Payment).filter(models.Payment.owner_id == current_user.id)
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
    return [_build_payment_out(p, current_user.id) for p in payments]


@router.get("/shared-with-me", response_model=List[schemas.PaymentOut])
def shared_with_me(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    from routers.auth import _get_or_create_canonical_person
    my_canonical = _get_or_create_canonical_person(current_user, db)
    split_payment_ids = (
        db.query(models.PaymentSplit.payment_id)
        .filter(
            models.PaymentSplit.person_id == my_canonical.id,
        )
        .distinct()
        .subquery()
    )
    payments = (
        db.query(models.Payment)
        .filter(
            models.Payment.id.in_(split_payment_ids),
            models.Payment.owner_id != current_user.id,
        )
        .order_by(models.Payment.date.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return [_build_payment_out(p, current_user.id) for p in payments]


@router.post("", response_model=schemas.PaymentOut, status_code=201)
def create_payment(
    body: schemas.PaymentCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    splits_data = body.splits or []
    payment = models.Payment(
        owner_id=current_user.id,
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
    return _build_payment_out(payment, current_user.id)


def _get_owned_payment(payment_id: int, current_user: models.User, db: Session) -> models.Payment:
    p = db.query(models.Payment).filter(
        models.Payment.id == payment_id,
        models.Payment.owner_id == current_user.id,
    ).first()
    if not p:
        raise HTTPException(404, "Payment not found")
    return p


def _get_accessible_payment(payment_id: int, current_user: models.User, db: Session) -> models.Payment:
    """Read-only access: payment owner, trip owner, or any member of the payment's trip."""
    p = db.query(models.Payment).filter(models.Payment.id == payment_id).first()
    if not p:
        raise HTTPException(404, "Payment not found")
    if p.owner_id == current_user.id:
        return p
    if p.trip_id:
        trip = db.query(models.Trip).filter(models.Trip.id == p.trip_id).first()
        if trip and trip.owner_id == current_user.id:
            return p
        member = db.query(models.TripMember).filter(
            models.TripMember.trip_id == p.trip_id,
            models.TripMember.linked_user_id == current_user.id,
        ).first()
        if member:
            return p
    raise HTTPException(403, "Not authorized to view this payment")


@router.get("/{payment_id}", response_model=schemas.PaymentOut)
def get_payment(
    payment_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    p = _get_accessible_payment(payment_id, current_user, db)
    return _build_payment_out(p, current_user.id)


@router.put("/{payment_id}", response_model=schemas.PaymentOut)
def update_payment(
    payment_id: int,
    body: schemas.PaymentUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    p = _get_owned_payment(payment_id, current_user, db)

    update_data = body.model_dump(exclude_none=True)
    splits_data = update_data.pop("splits", None)

    for k, v in update_data.items():
        setattr(p, k, v)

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
    return _build_payment_out(p, current_user.id)


@router.delete("/{payment_id}", status_code=204)
def delete_payment(
    payment_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    p = _get_owned_payment(payment_id, current_user, db)
    if p.bill_image_path:
        _delete_image(p.bill_image_path)
    db.delete(p)
    db.commit()


@router.post("/{payment_id}/image")
async def upload_bill_image(
    payment_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    p = _get_owned_payment(payment_id, current_user, db)

    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in (".jpg", ".jpeg", ".png", ".webp", ".pdf"):
        raise HTTPException(400, "Unsupported file type")

    if p.bill_image_path:
        _delete_image(p.bill_image_path)

    if _USE_CLOUDINARY and ext != ".pdf":
        result = cloudinary.uploader.upload(
            file.file,
            folder="paytrack",
            resource_type="image",
        )
        image_path = result["secure_url"]
        p.bill_content = None
        p.bill_content_type = None
    elif ext == ".pdf":
        pdf_bytes = await file.read()
        p.bill_content = pdf_bytes
        p.bill_content_type = "application/pdf"
        image_path = f"db:pdf:{file.filename}"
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
async def get_bill(
    payment_id: int,
    v: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user_from_token_or_query),
):
    p = _get_accessible_payment(payment_id, current_user, db)

    if p.bill_content:
        return StreamingResponse(
            iter([p.bill_content]),
            media_type=p.bill_content_type or "application/pdf",
            headers={"Content-Disposition": "inline", "Cache-Control": "public, max-age=86400"},
        )

    if not p.bill_image_path:
        raise HTTPException(404, "No bill attachment")

    path = p.bill_image_path
    ext = os.path.splitext(path.split("?")[0])[1].lower()
    media_type = _MEDIA_TYPES.get(ext, "application/octet-stream")

    if path.startswith("http"):
        async with httpx.AsyncClient(follow_redirects=True, timeout=30) as client:
            resp = await client.get(path)
        if resp.status_code != 200:
            raise HTTPException(502, f"Storage returned {resp.status_code} for bill")
        return StreamingResponse(
            iter([resp.content]),
            media_type=media_type,
            headers={"Content-Disposition": "inline", "Cache-Control": "public, max-age=86400"},
        )

    local = os.path.join(UPLOAD_DIR, path)
    if not os.path.exists(local):
        raise HTTPException(404, "File not found")
    return FileResponse(local, media_type=media_type, headers={"Content-Disposition": "inline"})


def _delete_image(path: str) -> None:
    if not path or path.startswith("db:"):
        return
    if path.startswith("http"):
        if _USE_CLOUDINARY:
            try:
                res_type = "raw" if "/raw/upload/" in path else "image"
                after_upload = path.split("/upload/")[-1]
                after_upload = re.sub(r"^v\d+/", "", after_upload)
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
    current_user: models.User = Depends(get_current_user),
):
    _get_owned_payment(payment_id, current_user, db)  # ownership check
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
    split.settled_amount = split.amount if body.is_settled else 0.0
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
        settled_amount=split.settled_amount or 0.0,
        remaining=round(split.amount - (split.settled_amount or 0.0), 2),
        is_settled=split.is_settled,
        settled_at=split.settled_at,
        notes=split.notes,
        created_at=split.created_at,
    )
