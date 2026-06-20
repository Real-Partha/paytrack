from datetime import datetime, timedelta
from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import func, cast, Date
from database import get_db, DATABASE_URL
import models, schemas
from dependencies import get_current_user
from routers.auth import _get_or_create_canonical_person

_IS_PG = DATABASE_URL.startswith("postgresql")

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


@router.get("/overview", response_model=schemas.OverviewStats)
def overview(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    now = datetime.utcnow()
    start_this = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    start_last = (start_this - timedelta(days=1)).replace(day=1)

    def month_total(start, end):
        return (
            db.query(func.sum(models.Payment.amount))
            .filter(
                models.Payment.owner_id == current_user.id,
                models.Payment.date >= start,
                models.Payment.date < end,
            )
            .scalar()
            or 0.0
        )

    total_this = month_total(start_this, now)
    total_last = month_total(start_last, start_this)

    _remainder = models.PaymentSplit.amount - models.PaymentSplit.settled_amount

    pending_owed = (
        db.query(func.sum(_remainder))
        .join(models.Payment, models.PaymentSplit.payment_id == models.Payment.id)
        .filter(
            models.PaymentSplit.is_settled == False,
            models.Payment.owner_id == current_user.id,
        )
        .scalar()
        or 0.0
    )

    payments_this_month = (
        db.query(func.count(models.Payment.id))
        .filter(
            models.Payment.owner_id == current_user.id,
            models.Payment.date >= start_this,
        )
        .scalar()
        or 0
    )

    largest = (
        db.query(func.max(models.Payment.amount))
        .filter(models.Payment.owner_id == current_user.id)
        .scalar()
        or 0.0
    )

    total_all = (
        db.query(func.sum(models.Payment.amount))
        .filter(models.Payment.owner_id == current_user.id)
        .scalar()
        or 0.0
    )

    # My net spend this month = what I paid - what others owe me (from my payments)
    # + what I owe others (from their payments), all scoped to this month.
    others_owe_me_this = (
        db.query(func.sum(_remainder))
        .join(models.Payment, models.PaymentSplit.payment_id == models.Payment.id)
        .filter(
            models.PaymentSplit.is_settled == False,
            models.Payment.owner_id == current_user.id,
            models.Payment.date >= start_this,
            models.Payment.date < now,
        )
        .scalar()
        or 0.0
    )

    my_canonical = _get_or_create_canonical_person(current_user, db)
    i_owe_others_this = (
        db.query(func.sum(_remainder))
        .join(models.Payment, models.PaymentSplit.payment_id == models.Payment.id)
        .filter(
            models.PaymentSplit.person_id == my_canonical.id,
            models.PaymentSplit.is_settled == False,
            models.Payment.owner_id != current_user.id,
            models.Payment.date >= start_this,
            models.Payment.date < now,
        )
        .scalar()
        or 0.0
    )

    net_spend_this_month = total_this - others_owe_me_this + i_owe_others_this

    total_i_owe = (
        db.query(func.sum(_remainder))
        .join(models.Payment, models.PaymentSplit.payment_id == models.Payment.id)
        .filter(
            models.PaymentSplit.person_id == my_canonical.id,
            models.PaymentSplit.is_settled == False,
            models.Payment.owner_id != current_user.id,
        )
        .scalar()
        or 0.0
    )
    net_position = pending_owed - total_i_owe

    return schemas.OverviewStats(
        total_this_month=total_this,
        total_last_month=total_last,
        total_pending_owed=pending_owed,
        total_i_owe=total_i_owe,
        net_position=net_position,
        payments_this_month=payments_this_month,
        largest_payment=largest,
        total_all_time=total_all,
        net_spend_this_month=net_spend_this_month,
    )


@router.get("/spending-by-category", response_model=List[schemas.CategorySpend])
def spending_by_category(
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    q = db.query(
        models.Payment.category_id,
        func.sum(models.Payment.amount).label("total"),
        func.count(models.Payment.id).label("count"),
    ).filter(models.Payment.owner_id == current_user.id)
    if date_from:
        q = q.filter(models.Payment.date >= date_from)
    if date_to:
        q = q.filter(models.Payment.date <= date_to)
    rows = q.group_by(models.Payment.category_id).all()

    result = []
    for row in rows:
        cat = (
            db.query(models.Category).filter(models.Category.id == row.category_id).first()
            if row.category_id
            else None
        )
        result.append(
            schemas.CategorySpend(
                category_id=row.category_id,
                category_name=cat.name if cat else "Uncategorized",
                category_icon=cat.icon if cat else "💰",
                category_color=cat.color if cat else "#6b7280",
                total=row.total,
                count=row.count,
            )
        )
    result.sort(key=lambda x: x.total, reverse=True)
    return result


@router.get("/spending-over-time", response_model=List[schemas.TimeSeriesPoint])
def spending_over_time(
    days: int = Query(30, ge=7, le=365),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    since = datetime.utcnow() - timedelta(days=days)
    day_expr = cast(models.Payment.date, Date) if _IS_PG else func.date(models.Payment.date)
    rows = (
        db.query(
            day_expr.label("day"),
            func.sum(models.Payment.amount).label("total"),
        )
        .filter(
            models.Payment.owner_id == current_user.id,
            models.Payment.date >= since,
        )
        .group_by(day_expr)
        .order_by(day_expr)
        .all()
    )
    return [schemas.TimeSeriesPoint(date=str(r.day), amount=r.total) for r in rows]


@router.get("/payment-methods", response_model=List[schemas.PaymentMethodSpend])
def payment_method_breakdown(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    rows = (
        db.query(
            models.Payment.payment_method_id,
            func.sum(models.Payment.amount).label("total"),
            func.count(models.Payment.id).label("count"),
        )
        .filter(models.Payment.owner_id == current_user.id)
        .group_by(models.Payment.payment_method_id)
        .all()
    )
    result = []
    for row in rows:
        method = (
            db.query(models.PaymentMethod)
            .filter(models.PaymentMethod.id == row.payment_method_id)
            .first()
            if row.payment_method_id
            else None
        )
        result.append(
            schemas.PaymentMethodSpend(
                method_id=row.payment_method_id,
                method_name=method.name if method else "Unknown",
                method_type=method.type if method else "OTHER",
                total=row.total,
                count=row.count,
            )
        )
    result.sort(key=lambda x: x.total, reverse=True)
    return result


@router.get("/monthly-comparison", response_model=List[schemas.TimeSeriesPoint])
def monthly_comparison(
    months: int = Query(6, ge=2, le=24),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    month_expr = (
        func.to_char(models.Payment.date, "YYYY-MM") if _IS_PG
        else func.strftime("%Y-%m", models.Payment.date)
    )
    rows = (
        db.query(
            month_expr.label("month"),
            func.sum(models.Payment.amount).label("total"),
        )
        .filter(models.Payment.owner_id == current_user.id)
        .group_by(month_expr)
        .order_by(month_expr.desc())
        .limit(months)
        .all()
    )
    return [schemas.TimeSeriesPoint(date=r.month, amount=r.total) for r in reversed(rows)]


@router.get("/people-owed", response_model=List[schemas.PersonOwed])
def people_owed(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _rem = models.PaymentSplit.amount - models.PaymentSplit.settled_amount
    rows = (
        db.query(
            models.PaymentSplit.person_id,
            func.sum(_rem).label("total"),
            func.count(models.PaymentSplit.id).label("cnt"),
        )
        .join(models.Payment, models.PaymentSplit.payment_id == models.Payment.id)
        .filter(
            models.PaymentSplit.is_settled == False,
            models.Payment.owner_id == current_user.id,
        )
        .group_by(models.PaymentSplit.person_id)
        .all()
    )
    result = []
    for row in rows:
        if row.total < 0.01:
            continue
        person = db.query(models.Person).filter(models.Person.id == row.person_id).first()
        if person:
            result.append(
                schemas.PersonOwed(
                    person_id=row.person_id,
                    person_name=person.name,
                    person_avatar_color=person.avatar_color,
                    total_owed=row.total,
                    unsettled_count=row.cnt,
                )
            )
    result.sort(key=lambda x: x.total_owed, reverse=True)
    return result


@router.get("/people-i-owe", response_model=List[schemas.PersonIOwe])
def people_i_owe(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    my_canonical = _get_or_create_canonical_person(current_user, db)
    _rem = models.PaymentSplit.amount - models.PaymentSplit.settled_amount
    rows = (
        db.query(
            models.Payment.owner_id,
            func.sum(_rem).label("total"),
            func.count(models.PaymentSplit.id).label("cnt"),
        )
        .join(models.Payment, models.PaymentSplit.payment_id == models.Payment.id)
        .filter(
            models.PaymentSplit.person_id == my_canonical.id,
            models.PaymentSplit.is_settled == False,
            models.Payment.owner_id != current_user.id,
        )
        .group_by(models.Payment.owner_id)
        .all()
    )
    result = []
    for row in rows:
        if row.total < 0.01:
            continue
        other_user = db.query(models.User).filter(models.User.id == row.owner_id).first()
        if not other_user:
            continue
        other_canonical = db.query(models.Person).filter(
            models.Person.canonical_for_user_id == row.owner_id,
            models.Person.is_canonical == True,
        ).first()
        if not other_canonical:
            continue
        result.append(
            schemas.PersonIOwe(
                person_id=other_canonical.id,
                person_name=other_canonical.name,
                person_avatar_color=other_canonical.avatar_color,
                total_i_owe=row.total,
                unsettled_count=row.cnt,
            )
        )
    result.sort(key=lambda x: x.total_i_owe, reverse=True)
    return result
