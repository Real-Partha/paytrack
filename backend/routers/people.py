from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List
from database import get_db
import models, schemas

router = APIRouter(prefix="/api/people", tags=["people"])


def _person_out(person: models.Person, db: Session) -> schemas.PersonOut:
    total_owed = (
        db.query(func.sum(models.PaymentSplit.amount))
        .filter(
            models.PaymentSplit.person_id == person.id,
            models.PaymentSplit.is_settled == False,
        )
        .scalar()
        or 0.0
    )
    data = schemas.PersonOut.model_validate(person)
    data.total_owed = total_owed
    return data


@router.get("", response_model=List[schemas.PersonOut])
def list_people(db: Session = Depends(get_db)):
    people = db.query(models.Person).order_by(models.Person.name).all()
    return [_person_out(p, db) for p in people]


@router.post("", response_model=schemas.PersonOut, status_code=201)
def create_person(body: schemas.PersonCreate, db: Session = Depends(get_db)):
    person = models.Person(**body.model_dump())
    db.add(person)
    db.commit()
    db.refresh(person)
    return _person_out(person, db)


@router.get("/{person_id}", response_model=schemas.PersonOut)
def get_person(person_id: int, db: Session = Depends(get_db)):
    person = db.query(models.Person).filter(models.Person.id == person_id).first()
    if not person:
        raise HTTPException(404, "Person not found")
    return _person_out(person, db)


@router.put("/{person_id}", response_model=schemas.PersonOut)
def update_person(person_id: int, body: schemas.PersonUpdate, db: Session = Depends(get_db)):
    person = db.query(models.Person).filter(models.Person.id == person_id).first()
    if not person:
        raise HTTPException(404, "Person not found")
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(person, k, v)
    db.commit()
    db.refresh(person)
    return _person_out(person, db)


@router.delete("/{person_id}", status_code=204)
def delete_person(person_id: int, db: Session = Depends(get_db)):
    person = db.query(models.Person).filter(models.Person.id == person_id).first()
    if not person:
        raise HTTPException(404, "Person not found")
    db.delete(person)
    db.commit()


@router.get("/{person_id}/splits", response_model=List[schemas.SplitOut])
def get_person_splits(person_id: int, settled: bool = None, db: Session = Depends(get_db)):
    person = db.query(models.Person).filter(models.Person.id == person_id).first()
    if not person:
        raise HTTPException(404, "Person not found")
    q = db.query(models.PaymentSplit).filter(models.PaymentSplit.person_id == person_id)
    if settled is not None:
        q = q.filter(models.PaymentSplit.is_settled == settled)
    splits = q.order_by(models.PaymentSplit.created_at.desc()).all()
    result = []
    for s in splits:
        result.append(schemas.SplitOut(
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
        ))
    return result
