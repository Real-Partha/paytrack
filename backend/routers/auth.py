import os
import re
import secrets
import cloudinary
import cloudinary.uploader
from datetime import datetime, timedelta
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

BREVO_API_KEY = os.getenv("BREVO_API_KEY")
BREVO_SENDER_EMAIL = os.getenv("BREVO_SENDER_EMAIL", "parthapratimpaul2003@gmail.com")
BREVO_SENDER_NAME = os.getenv("BREVO_SENDER_NAME", "PayTrack")

# In-memory OTP store: email → {code, expires, attempts, flow}
_otp_store: dict[str, dict] = {}

router = APIRouter(prefix="/auth", tags=["auth"])

GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID")


def _unique_username(base: str, db: Session) -> str:
    """Derive a unique username from email prefix, appending a number if taken."""
    username = re.sub(r"[^a-z0-9_]", "_", base.lower())[:28]
    candidate = username
    i = 1
    while db.query(models.User).filter(models.User.username == candidate).first():
        candidate = f"{username}_{i}"
        i += 1
    return candidate


def _get_or_create_canonical_person(user: models.User, db: Session) -> models.Person:
    """Ensure a canonical (globally shared) Person entry exists for this PayTrack user."""
    canonical = db.query(models.Person).filter(
        models.Person.canonical_for_user_id == user.id
    ).first()
    if not canonical:
        canonical = models.Person(
            owner_id=None,
            name=user.display_name,
            avatar_color=user.avatar_color,
            is_canonical=True,
            canonical_for_user_id=user.id,
        )
        db.add(canonical)
        db.flush()
    return canonical


def _backfill_orphaned_data(user_id: int, db: Session) -> None:
    other_user = db.query(models.User).filter(models.User.id != user_id).first()
    if other_user:
        return
    db.execute(text("UPDATE payments SET owner_id = :u WHERE owner_id IS NULL"), {"u": user_id})
    db.execute(text("UPDATE people SET owner_id = :u WHERE owner_id IS NULL"), {"u": user_id})
    db.execute(text("UPDATE payment_methods SET owner_id = :u WHERE owner_id IS NULL"), {"u": user_id})
    db.execute(
        text("UPDATE categories SET owner_id = :u WHERE owner_id IS NULL AND is_default = false"),
        {"u": user_id},
    )
    db.execute(text("UPDATE trips SET owner_id = :u WHERE owner_id IS NULL"), {"u": user_id})
    db.commit()


def _otp_email_html(otp: str, email: str, is_signup: bool) -> str:
    action = "create your PayTrack account" if is_signup else "sign in to PayTrack"
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Your PayTrack Verification Code</title>
</head>
<body style="margin:0;padding:0;background-color:#07070f;font-family:'Inter',system-ui,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background-color:#07070f;min-height:100vh;">
  <tr><td align="center" style="padding:40px 20px;">
    <table width="100%" style="max-width:520px;">

      <!-- Logo -->
      <tr><td align="center" style="padding-bottom:32px;">
        <table cellpadding="0" cellspacing="0">
          <tr>
            <td style="background:linear-gradient(135deg,#7c3aed,#ec4899);border-radius:16px;width:52px;height:52px;text-align:center;vertical-align:middle;">
              <span style="font-size:24px;line-height:52px;">&#9889;</span>
            </td>
            <td style="padding-left:12px;vertical-align:middle;">
              <div style="font-size:22px;font-weight:800;color:#ffffff;letter-spacing:-0.5px;">PayTrack</div>
              <div style="font-size:10px;font-weight:600;color:#a78bfa;letter-spacing:3px;text-transform:uppercase;margin-top:1px;">Assistant</div>
            </td>
          </tr>
        </table>
      </td></tr>

      <!-- Card -->
      <tr><td style="background:#0d0d1a;border:1px solid rgba(124,58,237,0.25);border-radius:24px;overflow:hidden;">

        <!-- Purple top accent bar -->
        <tr><td style="background:linear-gradient(90deg,#7c3aed,#ec4899);height:3px;"></td></tr>

        <tr><td style="padding:40px 40px 32px;">

          <!-- Headline -->
          <p style="margin:0 0 8px;font-size:24px;font-weight:700;color:#ffffff;">Verification Code</p>
          <p style="margin:0 0 32px;font-size:15px;color:#9ca3af;line-height:1.6;">
            Use the code below to {action}. It expires in <strong style="color:#a78bfa;">10 minutes</strong>.
          </p>

          <!-- OTP Box -->
          <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:32px;">
            <tr><td align="center">
              <div style="display:inline-block;background:linear-gradient(135deg,rgba(124,58,237,0.15),rgba(236,72,153,0.08));border:1px solid rgba(124,58,237,0.4);border-radius:16px;padding:24px 40px;">
                <span style="font-size:44px;font-weight:800;letter-spacing:12px;color:#ffffff;font-family:'Courier New',monospace;">{otp}</span>
              </div>
            </td></tr>
          </table>

          <!-- Security note -->
          <table width="100%" cellpadding="0" cellspacing="0" style="background:rgba(239,68,68,0.08);border:1px solid rgba(239,68,68,0.2);border-radius:12px;margin-bottom:24px;">
            <tr><td style="padding:14px 18px;">
              <p style="margin:0;font-size:13px;color:#fca5a5;line-height:1.5;">
                <strong>&#128274; Never share this code.</strong> PayTrack will never ask for your OTP via chat or phone.
              </p>
            </td></tr>
          </table>

          <p style="margin:0;font-size:13px;color:#6b7280;line-height:1.6;">
            This code was requested for <strong style="color:#9ca3af;">{email}</strong>.<br/>
            If you didn't request this, you can safely ignore this email.
          </p>

        </td></tr>
      </td></tr>

      <!-- Footer -->
      <tr><td align="center" style="padding-top:28px;">
        <p style="margin:0;font-size:12px;color:#374151;">
          &copy; 2025 PayTrack &nbsp;&bull;&nbsp;
          <span style="color:#6b7280;">Your smart payment assistant</span>
        </p>
      </td></tr>

    </table>
  </td></tr>
</table>
</body>
</html>"""


def _send_otp_email(to_email: str, otp: str, is_signup: bool) -> None:
    if not BREVO_API_KEY:
        print(f"[DEV — no BREVO_API_KEY] OTP for {to_email}: {otp}")
        return
    try:
        import requests as req
        resp = req.post(
            "https://api.brevo.com/v3/smtp/email",
            headers={"api-key": BREVO_API_KEY, "Content-Type": "application/json"},
            json={
                "sender": {"name": BREVO_SENDER_NAME, "email": BREVO_SENDER_EMAIL},
                "to": [{"email": to_email}],
                "subject": f"{otp} is your PayTrack verification code",
                "htmlContent": _otp_email_html(otp, to_email, is_signup),
            },
            timeout=10,
        )
        if resp.status_code >= 400:
            print(f"[WARN] Brevo error {resp.status_code}: {resp.text}")
    except Exception as exc:
        print(f"[WARN] Failed to send OTP email: {exc}")


# ── OTP endpoints ─────────────────────────────────────────────────────────────

@router.post("/otp/send", response_model=schemas.OtpSendResponse)
def send_otp(body: schemas.OtpSendRequest, db: Session = Depends(get_db)):
    email = body.email.lower().strip()
    if not email or "@" not in email:
        raise HTTPException(400, "Invalid email address")

    existing = db.query(models.User).filter(models.User.email == email).first()

    if body.flow == "login" and not existing:
        raise HTTPException(404, "No account found with this email. Please sign up instead.")
    if body.flow == "signup" and existing:
        raise HTTPException(409, "An account with this email already exists. Please sign in.")

    otp = str(secrets.randbelow(900000) + 100000)
    _otp_store[email] = {
        "code": otp,
        "expires": datetime.utcnow() + timedelta(minutes=10),
        "attempts": 0,
        "flow": body.flow,
    }

    _send_otp_email(email, otp, is_signup=(body.flow == "signup"))
    return schemas.OtpSendResponse(message="OTP sent", is_new_user=existing is None)


def _validate_otp(email: str, otp: str, flow: str, consume: bool = True) -> None:
    """Validate an OTP. If consume=True, removes it from store after success."""
    entry = _otp_store.get(email)
    if not entry:
        raise HTTPException(400, "No OTP found for this email. Please request a new code.")
    if entry["flow"] != flow:
        raise HTTPException(400, "OTP flow mismatch.")
    if datetime.utcnow() > entry["expires"]:
        _otp_store.pop(email, None)
        raise HTTPException(400, "OTP has expired. Please request a new code.")
    entry["attempts"] += 1
    if entry["attempts"] > 5:
        _otp_store.pop(email, None)
        raise HTTPException(429, "Too many incorrect attempts. Please request a new code.")
    if entry["code"] != otp.strip():
        remaining = max(0, 5 - entry["attempts"] + 1)
        raise HTTPException(400, f"Incorrect code. {remaining} attempt{'s' if remaining != 1 else ''} remaining.")
    if consume:
        _otp_store.pop(email, None)


# Keep old name as alias for login path
def _consume_otp(email: str, otp: str, flow: str) -> None:
    _validate_otp(email, otp, flow, consume=True)


@router.post("/otp/check")
def check_otp(body: schemas.OtpVerifyLoginRequest, db: Session = Depends(get_db)):
    """Pre-validate OTP without consuming it. Used before the signup profile step."""
    email = body.email.lower().strip()
    _validate_otp(email, body.otp, "signup", consume=False)
    return {"ok": True}


@router.post("/otp/verify/login", response_model=schemas.TokenOut)
def verify_login_otp(body: schemas.OtpVerifyLoginRequest, db: Session = Depends(get_db)):
    email = body.email.lower().strip()
    _consume_otp(email, body.otp, "login")
    user = db.query(models.User).filter(models.User.email == email).first()
    if not user:
        raise HTTPException(404, "Account not found.")
    return schemas.TokenOut(
        access_token=create_access_token(user.id),
        user=schemas.UserOut.model_validate(user),
    )


@router.post("/otp/verify/signup", response_model=schemas.TokenOut)
def verify_signup_otp(body: schemas.OtpSignupRequest, db: Session = Depends(get_db)):
    email = body.email.lower().strip()
    _consume_otp(email, body.otp, "signup")

    # Validate username
    username = body.username.lower().strip()
    if not _USERNAME_RE.match(username):
        raise HTTPException(400, "Username must be 3-30 chars: lowercase letters, digits, underscores only.")
    if db.query(models.User).filter(models.User.username == username).first():
        raise HTTPException(409, "Username already taken.")

    display_name = body.display_name.strip()
    if not display_name:
        raise HTTPException(400, "Display name cannot be empty.")

    existing = db.query(models.User).filter(models.User.email == email).first()
    if existing:
        raise HTTPException(409, "An account with this email already exists.")

    user = models.User(
        email=email,
        display_name=display_name,
        username=username,
    )
    db.add(user)
    db.flush()
    _get_or_create_canonical_person(user, db)
    db.commit()
    db.refresh(user)
    _backfill_orphaned_data(user.id, db)

    return schemas.TokenOut(
        access_token=create_access_token(user.id),
        user=schemas.UserOut.model_validate(user),
    )


# ── Google OAuth ──────────────────────────────────────────────────────────────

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

    user = db.query(models.User).filter(models.User.google_id == google_id).first()
    is_new = False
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
            is_new = True

    if is_new:
        _get_or_create_canonical_person(user, db)
    db.commit()
    db.refresh(user)
    _backfill_orphaned_data(user.id, db)

    return schemas.TokenOut(
        access_token=create_access_token(user.id),
        user=schemas.UserOut.model_validate(user),
    )


# ── Profile endpoints ─────────────────────────────────────────────────────────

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
    if body.show_nickname is not None:
        current_user.show_nickname = body.show_nickname

    # Sync canonical Person with updated display_name / avatar_color
    canonical = db.query(models.Person).filter(
        models.Person.canonical_for_user_id == current_user.id
    ).first()
    if canonical:
        canonical.name = current_user.display_name
        canonical.avatar_color = current_user.avatar_color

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


@router.get("/check-username-public", response_model=schemas.UsernameCheckOut)
def check_username_public(username: str, db: Session = Depends(get_db)):
    """Username availability check without auth — used during signup."""
    username = username.lower().strip()
    if not _USERNAME_RE.match(username):
        return schemas.UsernameCheckOut(available=False, username=username)
    taken = db.query(models.User).filter(models.User.username == username).first()
    return schemas.UsernameCheckOut(available=taken is None, username=username)


@router.post("/logout")
def logout():
    return {"ok": True}
