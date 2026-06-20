from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import func
from database import get_db
import models, schemas
from dependencies import get_current_user
from routers.auth import _get_or_create_canonical_person

router = APIRouter(prefix="/api/settlements", tags=["settlements"])


def _resolve_person_user(person_id: int, current_user: models.User, db: Session):
    """Given a person_id, return (person, other_user) where other_user is the
    PayTrack user that person represents. Raises 400 if person is not a
    canonical PayTrack user."""
    person = db.query(models.Person).filter(models.Person.id == person_id).first()
    if not person:
        raise HTTPException(404, "Person not found")
    if not person.canonical_for_user_id:
        raise HTTPException(400, "Settlements are only supported between PayTrack users. "
                            "Use per-split settle for local contacts.")
    if person.canonical_for_user_id == current_user.id:
        raise HTTPException(400, "Cannot create settlement with yourself")
    other_user = db.query(models.User).filter(
        models.User.id == person.canonical_for_user_id
    ).first()
    if not other_user:
        raise HTTPException(404, "Associated user not found")
    return person, other_user


@router.post("", response_model=schemas.SettlementOut, status_code=201)
def create_settlement(
    body: schemas.SettlementCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    person, other_user = _resolve_person_user(body.person_id, current_user, db)

    if body.amount <= 0:
        raise HTTPException(400, "Amount must be positive")
    if body.direction not in ("i_paid", "they_paid"):
        raise HTTPException(400, "Direction must be 'i_paid' or 'they_paid'")

    if body.direction == "i_paid":
        from_user_id = current_user.id
        to_user_id = other_user.id
    else:
        from_user_id = other_user.id
        to_user_id = current_user.id

    settlement = models.Settlement(
        from_user_id=from_user_id,
        to_user_id=to_user_id,
        amount=body.amount,
        notes=body.notes,
    )
    db.add(settlement)
    db.flush()

    splits_settled = _auto_settle_splits(
        from_user_id=from_user_id,
        to_user_id=to_user_id,
        amount=body.amount,
        db=db,
    )

    db.commit()
    db.refresh(settlement)

    from_user = db.query(models.User).filter(models.User.id == from_user_id).first()
    to_user = db.query(models.User).filter(models.User.id == to_user_id).first()

    return schemas.SettlementOut(
        id=settlement.id,
        from_user_id=from_user_id,
        from_user_name=from_user.display_name if from_user else "Unknown",
        to_user_id=to_user_id,
        to_user_name=to_user.display_name if to_user else "Unknown",
        amount=settlement.amount,
        notes=settlement.notes,
        splits_settled=splits_settled,
        created_at=settlement.created_at,
    )


def _auto_settle_splits(from_user_id: int, to_user_id: int, amount: float, db: Session) -> int:
    """Auto-settle the oldest unsettled splits between two users up to `amount`.
    from_user owes to_user, so we find splits where:
    - person_id = from_user's canonical person (from_user is the debtor)
    - payment.owner_id = to_user (to_user is the creditor who made the payment)
    Returns the number of splits settled."""
    from_canonical = db.query(models.Person).filter(
        models.Person.canonical_for_user_id == from_user_id,
        models.Person.is_canonical == True,
    ).first()
    if not from_canonical:
        return 0

    unsettled = (
        db.query(models.PaymentSplit)
        .join(models.Payment, models.PaymentSplit.payment_id == models.Payment.id)
        .filter(
            models.PaymentSplit.person_id == from_canonical.id,
            models.PaymentSplit.is_settled == False,
            models.Payment.owner_id == to_user_id,
        )
        .order_by(models.PaymentSplit.created_at.asc())
        .all()
    )

    remaining = amount
    settled_count = 0
    for split in unsettled:
        if remaining < 0.01:
            break
        if split.amount <= remaining + 0.01:
            split.is_settled = True
            split.settled_at = datetime.utcnow()
            remaining -= split.amount
            settled_count += 1

    return settled_count


@router.get("", response_model=List[schemas.SettlementOut])
def list_settlements(
    person_id: Optional[int] = Query(None),
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    q = db.query(models.Settlement).filter(
        (models.Settlement.from_user_id == current_user.id)
        | (models.Settlement.to_user_id == current_user.id)
    )

    if person_id is not None:
        person = db.query(models.Person).filter(models.Person.id == person_id).first()
        if person and person.canonical_for_user_id:
            other_uid = person.canonical_for_user_id
            q = q.filter(
                ((models.Settlement.from_user_id == current_user.id) & (models.Settlement.to_user_id == other_uid))
                | ((models.Settlement.from_user_id == other_uid) & (models.Settlement.to_user_id == current_user.id))
            )
        else:
            return []

    settlements = q.order_by(models.Settlement.created_at.desc()).offset(skip).limit(limit).all()

    user_cache: dict[int, str] = {}

    def user_name(uid: int) -> str:
        if uid not in user_cache:
            u = db.query(models.User).filter(models.User.id == uid).first()
            user_cache[uid] = u.display_name if u else "Unknown"
        return user_cache[uid]

    return [
        schemas.SettlementOut(
            id=s.id,
            from_user_id=s.from_user_id,
            from_user_name=user_name(s.from_user_id),
            to_user_id=s.to_user_id,
            to_user_name=user_name(s.to_user_id),
            amount=s.amount,
            notes=s.notes,
            splits_settled=0,
            created_at=s.created_at,
        )
        for s in settlements
    ]
