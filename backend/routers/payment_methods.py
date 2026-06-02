from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from database import get_db
import models, schemas
from dependencies import get_current_user

router = APIRouter(prefix="/api/payment-methods", tags=["payment-methods"])


def _get_owned_method(method_id: int, current_user: models.User, db: Session) -> models.PaymentMethod:
    method = db.query(models.PaymentMethod).filter(
        models.PaymentMethod.id == method_id,
        models.PaymentMethod.owner_id == current_user.id,
    ).first()
    if not method:
        raise HTTPException(404, "Payment method not found")
    return method


@router.get("", response_model=List[schemas.PaymentMethodOut])
def list_methods(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return (
        db.query(models.PaymentMethod)
        .filter(models.PaymentMethod.owner_id == current_user.id)
        .order_by(models.PaymentMethod.name)
        .all()
    )


@router.post("", response_model=schemas.PaymentMethodOut, status_code=201)
def create_method(
    body: schemas.PaymentMethodCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    method = models.PaymentMethod(owner_id=current_user.id, **body.model_dump())
    db.add(method)
    db.commit()
    db.refresh(method)
    return method


@router.get("/{method_id}", response_model=schemas.PaymentMethodOut)
def get_method(
    method_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return _get_owned_method(method_id, current_user, db)


@router.put("/{method_id}", response_model=schemas.PaymentMethodOut)
def update_method(
    method_id: int,
    body: schemas.PaymentMethodUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    method = _get_owned_method(method_id, current_user, db)
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(method, k, v)
    db.commit()
    db.refresh(method)
    return method


@router.delete("/{method_id}", status_code=204)
def delete_method(
    method_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    method = _get_owned_method(method_id, current_user, db)
    db.delete(method)
    db.commit()
