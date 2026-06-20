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


def _get_unsettled_splits(person_canonical_id: int, creditor_user_id: int, db: Session):
    """Get unsettled splits where person owes creditor, ordered oldest first."""
    return (
        db.query(models.PaymentSplit)
        .join(models.Payment, models.PaymentSplit.payment_id == models.Payment.id)
        .filter(
            models.PaymentSplit.person_id == person_canonical_id,
            models.PaymentSplit.is_settled == False,
            models.Payment.owner_id == creditor_user_id,
        )
        .order_by(models.PaymentSplit.created_at.asc())
        .all()
    )


def _apply_budget(splits, budget: float) -> int:
    """Apply a settlement budget to splits (oldest first), supporting partial.
    Returns the number of splits fully or partially settled."""
    count = 0
    for split in splits:
        if budget < 0.01:
            break
        remainder = split.amount - (split.settled_amount or 0.0)
        if remainder < 0.01:
            continue
        settle_this = min(remainder, budget)
        split.settled_amount = round((split.settled_amount or 0.0) + settle_this, 2)
        if split.settled_amount >= split.amount - 0.01:
            split.is_settled = True
            split.settled_amount = split.amount
            split.settled_at = datetime.utcnow()
        budget = round(budget - settle_this, 2)
        count += 1
    return count


def _auto_settle_splits(from_user_id: int, to_user_id: int, amount: float, db: Session) -> int:
    """Bidirectional, partial-aware settlement.
    from_user pays to_user `amount`. This clears:
    1. Cross-debts (to_user's splits in from_user's payments) — these cancel out
    2. Direct debts (from_user's splits in to_user's payments) — cleared by payment + cross-cancel

    Example: from=B, to=A, amount=1000
      B owes A 2000 (direct), A owes B 1000 (cross)
      Cross-cancel: settle A's 1000 split to B + 1000 of B's splits to A
      Payment: settle another 1000 of B's splits to A
      Total: 2000 of B→A settled, 1000 of A→B settled. Both zeroed."""
    from_canonical = db.query(models.Person).filter(
        models.Person.canonical_for_user_id == from_user_id,
        models.Person.is_canonical == True,
    ).first()
    to_canonical = db.query(models.Person).filter(
        models.Person.canonical_for_user_id == to_user_id,
        models.Person.is_canonical == True,
    ).first()
    if not from_canonical or not to_canonical:
        return 0

    # Cross-debts: to_user owes from_user (to_user's canonical in from_user's payments)
    cross_splits = _get_unsettled_splits(to_canonical.id, from_user_id, db)
    cross_total = sum(
        s.amount - (s.settled_amount or 0.0)
        for s in cross_splits
        if s.amount - (s.settled_amount or 0.0) > 0.01
    )

    # Settle cross-debts (these cancel against the direct debt)
    cross_count = _apply_budget(cross_splits, cross_total)

    # Direct debts: from_user owes to_user — cleared by payment + cross-cancel
    direct_splits = _get_unsettled_splits(from_canonical.id, to_user_id, db)
    total_clearance = round(amount + cross_total, 2)
    direct_count = _apply_budget(direct_splits, total_clearance)

    return cross_count + direct_count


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
