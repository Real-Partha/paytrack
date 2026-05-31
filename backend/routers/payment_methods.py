from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from database import get_db
import models, schemas

router = APIRouter(prefix="/api/payment-methods", tags=["payment-methods"])


@router.get("", response_model=List[schemas.PaymentMethodOut])
def list_methods(db: Session = Depends(get_db)):
    return db.query(models.PaymentMethod).order_by(models.PaymentMethod.name).all()


@router.post("", response_model=schemas.PaymentMethodOut, status_code=201)
def create_method(body: schemas.PaymentMethodCreate, db: Session = Depends(get_db)):
    method = models.PaymentMethod(**body.model_dump())
    db.add(method)
    db.commit()
    db.refresh(method)
    return method


@router.get("/{method_id}", response_model=schemas.PaymentMethodOut)
def get_method(method_id: int, db: Session = Depends(get_db)):
    method = db.query(models.PaymentMethod).filter(models.PaymentMethod.id == method_id).first()
    if not method:
        raise HTTPException(404, "Payment method not found")
    return method


@router.put("/{method_id}", response_model=schemas.PaymentMethodOut)
def update_method(method_id: int, body: schemas.PaymentMethodUpdate, db: Session = Depends(get_db)):
    method = db.query(models.PaymentMethod).filter(models.PaymentMethod.id == method_id).first()
    if not method:
        raise HTTPException(404, "Payment method not found")
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(method, k, v)
    db.commit()
    db.refresh(method)
    return method


@router.delete("/{method_id}", status_code=204)
def delete_method(method_id: int, db: Session = Depends(get_db)):
    method = db.query(models.PaymentMethod).filter(models.PaymentMethod.id == method_id).first()
    if not method:
        raise HTTPException(404, "Payment method not found")
    db.delete(method)
    db.commit()
