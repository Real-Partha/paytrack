import os
import re
import cloudinary
import cloudinary.uploader
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy import text
from sqlalchemy.orm import Session
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests

from database import get_db
import models
import schemas
from auth_utils import create_access_token
from dependencies import get_current_user

_USE_CLOUDINARY = bool(os.getenv("CLOUDINARY_URL"))
_USERNAME_RE = re.compile(r"^[a-z0-9_]{3,30}$")

router = APIRouter(prefix="/auth", tags=["auth"])

GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID")


def _unique_username(base: str, db: Session) -> str:
    """Derive a unique username from email prefix, appending a number if taken."""
    username = base.lower().replace(".", "_").replace("+", "_")[:30]
    candidate = username
    i = 1
    while db.query(models.User).filter(models.User.username == candidate).first():
        candidate = f"{username}{i}"
        i += 1
    return candidate


def _backfill_orphaned_data(user_id: int, db: Session) -> None:
    """On first-user registration, assign all pre-auth rows to that user.
    Skipped if any other user already exists (data is already owned)."""
    other_user = db.query(models.User).filter(models.User.id != user_id).first()
    if other_user:
        return
    db.execute(text("UPDATE payments SET owner_id = :u WHERE owner_id IS NULL"), {"u": user_id})
    db.execute(text("UPDATE people SET owner_id = :u WHERE owner_id IS NULL"), {"u": user_id})
    db.execute(text("UPDATE payment_methods SET owner_id = :u WHERE owner_id IS NULL"), {"u": user_id})
    # Leave is_default categories as NULL (global); migrate custom ones only
    db.execute(
        text("UPDATE categories SET owner_id = :u WHERE owner_id IS NULL AND is_default = false"),
        {"u": user_id},
    )
    db.execute(text("UPDATE trips SET owner_id = :u WHERE owner_id IS NULL"), {"u": user_id})
    db.commit()


@router.post("/google", response_model=schemas.TokenOut)
def google_auth(body: schemas.GoogleAuthRequest, db: Session = Depends(get_db)):
    if not GOOGLE_CLIENT_ID:
        raise HTTPException(500, "Google OAuth not configured on server")
    try:
        info = id_token.verify_oauth2_token(
            body.credential,
            google_requests.Request(),
            GOOGLE_CLIENT_ID,
        )
    except ValueError as exc:
        raise HTTPException(400, f"Invalid Google credential: {exc}")

    google_id = info["sub"]
    email = info["email"]
    display_name = info.get("name") or email.split("@")[0]
    avatar_url = info.get("picture")

    # Find by Google ID first, then by email (links existing accounts)
    user = db.query(models.User).filter(models.User.google_id == google_id).first()
    if not user:
        user = db.query(models.User).filter(models.User.email == email).first()
        if user:
            user.google_id = google_id
            if not user.avatar_url and avatar_url:
                user.avatar_url = avatar_url
        else:
            username = _unique_username(email.split("@")[0], db)
            user = models.User(
                email=email,
                google_id=google_id,
                display_name=display_name,
                username=username,
                avatar_url=avatar_url,
            )
            db.add(user)
            db.flush()

    db.commit()
    db.refresh(user)
    _backfill_orphaned_data(user.id, db)

    return schemas.TokenOut(
        access_token=create_access_token(user.id),
        user=schemas.UserOut.model_validate(user),
    )


@router.get("/me", response_model=schemas.UserOut)
def get_me(current_user: models.User = Depends(get_current_user)):
    return schemas.UserOut.model_validate(current_user)


@router.patch("/me", response_model=schemas.UserOut)
def update_profile(
    body: schemas.UpdateProfileRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    if body.username is not None:
        username = body.username.lower().strip()
        if not _USERNAME_RE.match(username):
            raise HTTPException(400, "Username must be 3-30 chars: lowercase letters, digits, underscores only")
        existing = db.query(models.User).filter(
            models.User.username == username,
            models.User.id != current_user.id,
        ).first()
        if existing:
            raise HTTPException(409, "Username already taken")
        current_user.username = username
    if body.display_name is not None:
        dn = body.display_name.strip()
        if not dn:
            raise HTTPException(400, "Display name cannot be empty")
        current_user.display_name = dn
    if body.avatar_color is not None:
        current_user.avatar_color = body.avatar_color
    db.commit()
    db.refresh(current_user)
    return schemas.UserOut.model_validate(current_user)


@router.post("/me/avatar", response_model=schemas.UserOut)
async def upload_avatar(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in (".jpg", ".jpeg", ".png", ".webp", ".gif"):
        raise HTTPException(400, "Only image files are supported (jpg, png, webp, gif)")

    if _USE_CLOUDINARY:
        result = cloudinary.uploader.upload(
            file.file,
            folder="paytrack/avatars",
            resource_type="image",
            transformation=[{"width": 400, "height": 400, "crop": "fill", "gravity": "face"}],
        )
        current_user.avatar_url = result["secure_url"]
    else:
        raise HTTPException(501, "Avatar upload requires Cloudinary to be configured")

    db.commit()
    db.refresh(current_user)
    return schemas.UserOut.model_validate(current_user)


@router.get("/check-username", response_model=schemas.UsernameCheckOut)
def check_username(
    username: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    username = username.lower().strip()
    if not _USERNAME_RE.match(username):
        return schemas.UsernameCheckOut(available=False, username=username)
    if username == current_user.username:
        return schemas.UsernameCheckOut(available=True, username=username)
    taken = db.query(models.User).filter(models.User.username == username).first()
    return schemas.UsernameCheckOut(available=taken is None, username=username)


@router.post("/logout")
def logout():
    # Token is stateless (JWT) — client just discards it.
    return {"ok": True}
