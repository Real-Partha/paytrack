from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from database import get_db
import models, schemas

router = APIRouter(prefix="/api/trips", tags=["trips"])


def _build_trip_out(t: models.Trip) -> schemas.TripOut:
    total = sum(p.amount for p in t.payments)
    return schemas.TripOut(
        id=t.id,
        name=t.name,
        destination=t.destination,
        description=t.description,
        start_date=t.start_date,
        end_date=t.end_date,
        created_at=t.created_at,
        members=[
            schemas.TripMemberOut(
                id=m.id,
                person_id=m.person_id,
                person_name=m.person.name,
                person_avatar_color=m.person.avatar_color,
            )
            for m in t.members
        ],
        total_spent=total,
        payment_count=len(t.payments),
    )


@router.get("", response_model=List[schemas.TripOut])
def list_trips(db: Session = Depends(get_db)):
    trips = db.query(models.Trip).order_by(models.Trip.created_at.desc()).all()
    return [_build_trip_out(t) for t in trips]


@router.post("", response_model=schemas.TripOut, status_code=201)
def create_trip(body: schemas.TripCreate, db: Session = Depends(get_db)):
    trip = models.Trip(
        name=body.name,
        destination=body.destination,
        description=body.description,
        start_date=body.start_date,
        end_date=body.end_date,
    )
    db.add(trip)
    db.flush()

    seen = set()
    for person_id in (body.member_ids or []):
        if person_id in seen:
            continue
        seen.add(person_id)
        person = db.query(models.Person).filter(models.Person.id == person_id).first()
        if person:
            db.add(models.TripMember(trip_id=trip.id, person_id=person_id))

    db.commit()
    db.refresh(trip)
    return _build_trip_out(trip)


@router.get("/{trip_id}", response_model=schemas.TripOut)
def get_trip(trip_id: int, db: Session = Depends(get_db)):
    t = db.query(models.Trip).filter(models.Trip.id == trip_id).first()
    if not t:
        raise HTTPException(404, "Trip not found")
    return _build_trip_out(t)


@router.put("/{trip_id}", response_model=schemas.TripOut)
def update_trip(trip_id: int, body: schemas.TripUpdate, db: Session = Depends(get_db)):
    t = db.query(models.Trip).filter(models.Trip.id == trip_id).first()
    if not t:
        raise HTTPException(404, "Trip not found")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(t, k, v)
    db.commit()
    db.refresh(t)
    return _build_trip_out(t)


@router.delete("/{trip_id}", status_code=204)
def delete_trip(trip_id: int, db: Session = Depends(get_db)):
    t = db.query(models.Trip).filter(models.Trip.id == trip_id).first()
    if not t:
        raise HTTPException(404, "Trip not found")
    for p in t.payments:
        p.trip_id = None
    db.flush()
    db.delete(t)
    db.commit()


@router.post("/{trip_id}/members", response_model=schemas.TripMemberOut, status_code=201)
def add_member(trip_id: int, body: schemas.TripMemberAdd, db: Session = Depends(get_db)):
    t = db.query(models.Trip).filter(models.Trip.id == trip_id).first()
    if not t:
        raise HTTPException(404, "Trip not found")
    person = db.query(models.Person).filter(models.Person.id == body.person_id).first()
    if not person:
        raise HTTPException(404, "Person not found")
    existing = db.query(models.TripMember).filter(
        models.TripMember.trip_id == trip_id,
        models.TripMember.person_id == body.person_id,
    ).first()
    if existing:
        raise HTTPException(400, "Already a member")
    member = models.TripMember(trip_id=trip_id, person_id=body.person_id)
    db.add(member)
    db.commit()
    db.refresh(member)
    return schemas.TripMemberOut(
        id=member.id,
        person_id=member.person_id,
        person_name=person.name,
        person_avatar_color=person.avatar_color,
    )


@router.delete("/{trip_id}/members/{person_id}", status_code=204)
def remove_member(trip_id: int, person_id: int, db: Session = Depends(get_db)):
    member = db.query(models.TripMember).filter(
        models.TripMember.trip_id == trip_id,
        models.TripMember.person_id == person_id,
    ).first()
    if not member:
        raise HTTPException(404, "Member not found")
    db.delete(member)
    db.commit()
