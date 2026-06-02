from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func, or_
from typing import List
from database import get_db
import models, schemas
from dependencies import get_current_user

router = APIRouter(prefix="/api/categories", tags=["categories"])


def _cat_out(cat: models.Category, current_user: models.User, db: Session) -> schemas.CategoryOut:
    total = (
        db.query(func.sum(models.Payment.amount))
        .filter(
            models.Payment.category_id == cat.id,
            models.Payment.owner_id == current_user.id,
        )
        .scalar()
        or 0.0
    )
    data = schemas.CategoryOut.model_validate(cat)
    data.total_spent = total
    return data


@router.get("", response_model=List[schemas.CategoryOut])
def list_categories(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    # Global default categories (owner_id IS NULL) + user's own custom categories
    cats = (
        db.query(models.Category)
        .filter(
            or_(
                models.Category.owner_id == current_user.id,
                models.Category.owner_id == None,
            )
        )
        .order_by(models.Category.name)
        .all()
    )
    return [_cat_out(c, current_user, db) for c in cats]


@router.post("", response_model=schemas.CategoryOut, status_code=201)
def create_category(
    body: schemas.CategoryCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    cat = models.Category(owner_id=current_user.id, **body.model_dump())
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return _cat_out(cat, current_user, db)


def _get_owned_category(cat_id: int, current_user: models.User, db: Session) -> models.Category:
    cat = db.query(models.Category).filter(
        models.Category.id == cat_id,
        models.Category.owner_id == current_user.id,
    ).first()
    if not cat:
        raise HTTPException(404, "Category not found or is a global default")
    return cat


@router.get("/{cat_id}", response_model=schemas.CategoryOut)
def get_category(
    cat_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    # Allow reading global categories too
    cat = db.query(models.Category).filter(
        models.Category.id == cat_id,
        or_(models.Category.owner_id == current_user.id, models.Category.owner_id == None),
    ).first()
    if not cat:
        raise HTTPException(404, "Category not found")
    return _cat_out(cat, current_user, db)


@router.put("/{cat_id}", response_model=schemas.CategoryOut)
def update_category(
    cat_id: int,
    body: schemas.CategoryUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    cat = _get_owned_category(cat_id, current_user, db)
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(cat, k, v)
    db.commit()
    db.refresh(cat)
    return _cat_out(cat, current_user, db)


@router.delete("/{cat_id}", status_code=204)
def delete_category(
    cat_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    cat = _get_owned_category(cat_id, current_user, db)
    db.delete(cat)
    db.commit()
