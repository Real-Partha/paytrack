from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List, Optional
from database import get_db
import models, schemas
from dependencies import get_current_user
from routers.auth import _get_or_create_canonical_person

router = APIRouter(prefix="/api/people", tags=["people"])


def _viewer_nickname(person_id: int, viewer_user_id: int, db: Session) -> Optional[str]:
    nn = db.query(models.PersonNickname).filter(
        models.PersonNickname.person_id == person_id,
        models.PersonNickname.viewer_user_id == viewer_user_id,
    ).first()
    return nn.nickname if nn else None


def _person_out(person: models.Person, current_user: models.User, db: Session) -> schemas.PersonOut:
    _remainder = models.PaymentSplit.amount - models.PaymentSplit.settled_amount
    total_owed = (
        db.query(func.sum(_remainder))
        .join(models.Payment, models.PaymentSplit.payment_id == models.Payment.id)
        .filter(
            models.PaymentSplit.person_id == person.id,
            models.PaymentSplit.is_settled == False,
            models.Payment.owner_id == current_user.id,
        )
        .scalar()
        or 0.0
    )
    i_owe = 0.0
    if person.canonical_for_user_id:
        my_person = _get_or_create_canonical_person(current_user, db)
        i_owe = (
            db.query(func.sum(_remainder))
            .join(models.Payment, models.PaymentSplit.payment_id == models.Payment.id)
            .filter(
                models.PaymentSplit.person_id == my_person.id,
                models.PaymentSplit.is_settled == False,
                models.Payment.owner_id == person.canonical_for_user_id,
            )
            .scalar()
            or 0.0
        )

    data = schemas.PersonOut.model_validate(person)
    data.total_owed = total_owed
    data.i_owe = i_owe
    data.net_balance = total_owed - i_owe
    data.is_canonical = person.is_canonical
    data.canonical_for_user_id = person.canonical_for_user_id
    data.nickname = _viewer_nickname(person.id, current_user.id, db)
    if person.canonical_user:
        data.linked_user = schemas.UserPublicOut.model_validate(person.canonical_user)
        data.linked_user_id = person.canonical_for_user_id
    elif person.linked_user:
        data.linked_user = schemas.UserPublicOut.model_validate(person.linked_user)
        data.linked_user_id = person.linked_user_id
    return data


def _get_accessible_person(person_id: int, current_user: models.User, db: Session) -> models.Person:
    """Return person if it's the user's local contact OR a canonical person in their contacts."""
    person = db.query(models.Person).filter(models.Person.id == person_id).first()
    if not person:
        raise HTTPException(404, "Person not found")
    # Own local contact
    if person.owner_id == current_user.id:
        return person
    # Canonical person that the user has added to contacts
    if person.is_canonical:
        contact = db.query(models.UserContact).filter(
            models.UserContact.owner_user_id == current_user.id,
            models.UserContact.canonical_person_id == person.id,
        ).first()
        if contact:
            return person
    raise HTTPException(404, "Person not found")


def _get_owned_person(person_id: int, current_user: models.User, db: Session) -> models.Person:
    """Local non-canonical contact owned by current user — for edit/delete."""
    person = db.query(models.Person).filter(
        models.Person.id == person_id,
        models.Person.owner_id == current_user.id,
        models.Person.is_canonical == False,
    ).first()
    if not person:
        raise HTTPException(404, "Person not found")
    return person


@router.get("", response_model=List[schemas.PersonOut])
def list_people(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    # Local (non-canonical) contacts owned by this user
    local = (
        db.query(models.Person)
        .filter(models.Person.owner_id == current_user.id, models.Person.is_canonical == False)
        .all()
    )
    # Canonical PayTrack contacts added via UserContact
    contact_canonical = (
        db.query(models.Person)
        .join(models.UserContact, models.UserContact.canonical_person_id == models.Person.id)
        .filter(models.UserContact.owner_user_id == current_user.id)
        .all()
    )
    # Also include canonical persons of all trip members AND trip owners for trips the user
    # is involved in (owned or any-status member). Needed so the split picker shows everyone.
    owned_trip_ids = [r[0] for r in db.query(models.Trip.id).filter(models.Trip.owner_id == current_user.id).all()]
    member_trip_ids = [r[0] for r in db.query(models.TripMember.trip_id).filter(
        models.TripMember.linked_user_id == current_user.id,
    ).all()]
    all_trip_ids = list(set(owned_trip_ids + member_trip_ids))
    trip_member_persons: list[models.Person] = []
    if all_trip_ids:
        # Canonical persons of all TripMembers in those trips
        trip_member_person_ids = [r[0] for r in db.query(models.TripMember.person_id).filter(
            models.TripMember.trip_id.in_(all_trip_ids),
        ).distinct().all()]
        if trip_member_person_ids:
            trip_member_persons = db.query(models.Person).filter(
                models.Person.id.in_(trip_member_person_ids),
                models.Person.is_canonical == True,
            ).all()
        # Also include canonical persons of trip owners (they are not in TripMember)
        trip_owner_user_ids = [r[0] for r in db.query(models.Trip.owner_id).filter(
            models.Trip.id.in_(all_trip_ids),
        ).distinct().all()]
        if trip_owner_user_ids:
            owner_canonical = db.query(models.Person).filter(
                models.Person.canonical_for_user_id.in_(trip_owner_user_ids),
                models.Person.is_canonical == True,
            ).all()
            trip_member_persons = trip_member_persons + owner_canonical

    # Deduplicate by person id; exclude the current user's own canonical person
    seen_ids: set[int] = set()
    all_people: list[models.Person] = []
    for p in local + contact_canonical + trip_member_persons:
        if p.id not in seen_ids and p.canonical_for_user_id != current_user.id:
            seen_ids.add(p.id)
            all_people.append(p)

    all_people.sort(key=lambda p: p.name.lower())
    return [_person_out(p, current_user, db) for p in all_people]


@router.post("", response_model=schemas.PersonOut, status_code=201)
def create_person(
    body: schemas.PersonCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Create a local (non-PayTrack) contact."""
    person = models.Person(owner_id=current_user.id, is_canonical=False, **body.model_dump())
    db.add(person)
    db.commit()
    db.refresh(person)
    return _person_out(person, current_user, db)


@router.get("/{person_id}", response_model=schemas.PersonOut)
def get_person(
    person_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    person = _get_accessible_person(person_id, current_user, db)
    return _person_out(person, current_user, db)


@router.put("/{person_id}", response_model=schemas.PersonOut)
def update_person(
    person_id: int,
    body: schemas.PersonUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Update a local contact. Canonical persons cannot have name/avatar edited here."""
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
    """Delete a local contact."""
    person = _get_owned_person(person_id, current_user, db)
    db.delete(person)
    db.commit()


# ── PayTrack Contacts (canonical persons) ─────────────────────────────────────

@router.post("/contacts", response_model=schemas.PersonOut, status_code=201)
def add_contact(
    body: schemas.AddContactRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Add a PayTrack user to your contacts by @username."""
    username = body.username.lower().strip().lstrip("@")
    target_user = db.query(models.User).filter(models.User.username == username).first()
    if not target_user:
        raise HTTPException(404, f"No PayTrack user found with username @{username}")
    if target_user.id == current_user.id:
        raise HTTPException(400, "You cannot add yourself as a contact")

    # Get or create canonical Person for that user
    canonical = db.query(models.Person).filter(
        models.Person.canonical_for_user_id == target_user.id
    ).first()
    if not canonical:
        canonical = models.Person(
            owner_id=None,
            name=target_user.display_name,
            avatar_color=target_user.avatar_color,
            is_canonical=True,
            canonical_for_user_id=target_user.id,
        )
        db.add(canonical)
        db.flush()

    # Create UserContact if not already added
    existing = db.query(models.UserContact).filter(
        models.UserContact.owner_user_id == current_user.id,
        models.UserContact.canonical_person_id == canonical.id,
    ).first()
    if not existing:
        db.add(models.UserContact(
            owner_user_id=current_user.id,
            canonical_person_id=canonical.id,
        ))

    db.commit()
    db.refresh(canonical)
    return _person_out(canonical, current_user, db)


@router.delete("/contacts/{canonical_person_id}", status_code=204)
def remove_contact(
    canonical_person_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Remove a PayTrack user from your contacts (does not delete the Person)."""
    # Collect all trips the current user is involved in (owned or any-status member)
    owned_trip_ids = [r[0] for r in db.query(models.Trip.id).filter(models.Trip.owner_id == current_user.id).all()]
    member_trip_ids = [r[0] for r in db.query(models.TripMember.trip_id).filter(
        models.TripMember.linked_user_id == current_user.id,
    ).all()]
    all_trip_ids = list(set(owned_trip_ids + member_trip_ids))

    # Block if this person is an active trip member in any of those trips
    if all_trip_ids:
        in_trip = db.query(models.TripMember).filter(
            models.TripMember.person_id == canonical_person_id,
            models.TripMember.trip_id.in_(all_trip_ids),
        ).first()
        if in_trip:
            trip = db.query(models.Trip).filter(models.Trip.id == in_trip.trip_id).first()
            trip_name = trip.name if trip else "one of your trips"
            raise HTTPException(400, f"This contact is a member of \"{trip_name}\" and cannot be removed while they are part of that trip.")

    # Block if this person is the owner of any of those trips
    person = db.query(models.Person).filter(models.Person.id == canonical_person_id).first()
    if person and person.canonical_for_user_id and all_trip_ids:
        owns_trip = db.query(models.Trip).filter(
            models.Trip.owner_id == person.canonical_for_user_id,
            models.Trip.id.in_(all_trip_ids),
        ).first()
        if owns_trip:
            raise HTTPException(400, f"This contact is the owner of \"{owns_trip.name}\" and cannot be removed while you are part of that trip.")

    contact = db.query(models.UserContact).filter(
        models.UserContact.owner_user_id == current_user.id,
        models.UserContact.canonical_person_id == canonical_person_id,
    ).first()
    if not contact:
        raise HTTPException(404, "Contact not found")

    db.delete(contact)
    db.commit()


# ── Nickname ──────────────────────────────────────────────────────────────────

@router.put("/{person_id}/nickname", response_model=schemas.PersonOut)
def set_nickname(
    person_id: int,
    body: schemas.NicknameRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Set or clear the viewer's personal nickname for a person."""
    person = _get_accessible_person(person_id, current_user, db)
    existing = db.query(models.PersonNickname).filter(
        models.PersonNickname.person_id == person.id,
        models.PersonNickname.viewer_user_id == current_user.id,
    ).first()
    if body.nickname:
        if existing:
            existing.nickname = body.nickname
        else:
            db.add(models.PersonNickname(
                viewer_user_id=current_user.id,
                person_id=person.id,
                nickname=body.nickname,
            ))
    else:
        if existing:
            db.delete(existing)
    db.commit()
    db.refresh(person)
    return _person_out(person, current_user, db)


# ── Splits ────────────────────────────────────────────────────────────────────

@router.get("/{person_id}/splits", response_model=List[schemas.SplitOut])
def get_person_splits(
    person_id: int,
    settled: bool = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _get_accessible_person(person_id, current_user, db)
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
            settled_amount=s.settled_amount or 0.0,
            remaining=round(s.amount - (s.settled_amount or 0.0), 2),
            is_settled=s.is_settled,
            settled_at=s.settled_at,
            notes=s.notes,
            created_at=s.created_at,
        )
        for s in splits
    ]
