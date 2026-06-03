from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from database import get_db
import models
import schemas
from dependencies import get_current_user

router = APIRouter(prefix="/api/users", tags=["users"])


@router.get("/lookup/{username}", response_model=schemas.UserPublicOut)
def lookup_by_username(
    username: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    user = db.query(models.User).filter(models.User.username == username.lower().strip()).first()
    if not user:
        raise HTTPException(404, f"No user found with username @{username}")
    return schemas.UserPublicOut.model_validate(user)
