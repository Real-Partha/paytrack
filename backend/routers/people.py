from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List
from database import get_db
import models, schemas
from dependencies import get_current_user

router = APIRouter(prefix="/api/people", tags=["people"])


def _person_out(person: models.Person, current_user: models.User, db: Session) -> schemas.PersonOut:
    total_owed = (
        db.query(func.sum(models.PaymentSplit.amount))
        .join(models.Payment, models.PaymentSplit.payment_id == models.Payment.id)
        .filter(
            models.PaymentSplit.person_id == person.id,
            models.PaymentSplit.is_settled == False,
            models.Payment.owner_id == current_user.id,
        )
        .scalar()
        or 0.0
    )
    data = schemas.PersonOut.model_validate(person)
    data.total_owed = total_owed
    if person.linked_user:
        data.linked_user = schemas.UserPublicOut.model_validate(person.linked_user)
        data.linked_user_id = person.linked_user_id
    return data


@router.get("", response_model=List[schemas.PersonOut])
def list_people(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    people = (
        db.query(models.Person)
        .filter(models.Person.owner_id == current_user.id)
        .order_by(models.Person.name)
        .all()
    )
    return [_person_out(p, current_user, db) for p in people]


@router.post("", response_model=schemas.PersonOut, status_code=201)
def create_person(
    body: schemas.PersonCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    person = models.Person(owner_id=current_user.id, **body.model_dump())
    db.add(person)
    db.commit()
    db.refresh(person)
    return _person_out(person, current_user, db)


def _get_owned_person(person_id: int, current_user: models.User, db: Session) -> models.Person:
    person = db.query(models.Person).filter(
        models.Person.id == person_id,
        models.Person.owner_id == current_user.id,
    ).first()
    if not person:
        raise HTTPException(404, "Person not found")
    return person


@router.get("/{person_id}", response_model=schemas.PersonOut)
def get_person(
    person_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    person = _get_owned_person(person_id, current_user, db)
    return _person_out(person, current_user, db)


@router.put("/{person_id}", response_model=schemas.PersonOut)
def update_person(
    person_id: int,
    body: schemas.PersonUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    person = _get_owned_person(person_id, current_user, db)
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(person, k, v)
    db.commit()
    db.refresh(person)
    return _person_out(person, current_user, db)


@router.delete("/{person_id}", status_code=204)
def delete_person(
    person_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    person = _get_owned_person(person_id, current_user, db)
    db.delete(person)
    db.commit()


@router.post("/{person_id}/link", response_model=schemas.PersonOut)
def link_person(
    person_id: int,
    body: schemas.LinkPersonRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    person = _get_owned_person(person_id, current_user, db)
    username = body.username.lower().strip()
    linked = db.query(models.User).filter(models.User.username == username).first()
    if not linked:
        raise HTTPException(404, f"No user found with username @{username}")
    if linked.id == current_user.id:
        raise HTTPException(400, "You cannot link yourself")
    person.linked_user_id = linked.id
    db.commit()
    db.refresh(person)
    return _person_out(person, current_user, db)


@router.delete("/{person_id}/link", response_model=schemas.PersonOut)
def unlink_person(
    person_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    person = _get_owned_person(person_id, current_user, db)
    person.linked_user_id = None
    db.commit()
    db.refresh(person)
    return _person_out(person, current_user, db)


@router.get("/{person_id}/splits", response_model=List[schemas.SplitOut])
def get_person_splits(
    person_id: int,
    settled: bool = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _get_owned_person(person_id, current_user, db)
    q = (
        db.query(models.PaymentSplit)
        .join(models.Payment, models.PaymentSplit.payment_id == models.Payment.id)
        .filter(
            models.PaymentSplit.person_id == person_id,
            models.Payment.owner_id == current_user.id,
        )
    )
    if settled is not None:
        q = q.filter(models.PaymentSplit.is_settled == settled)
    splits = q.order_by(models.PaymentSplit.created_at.desc()).all()
    return [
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
        for s in splits
    ]
