from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session

from database import get_db
import models, schemas
from dependencies import get_current_user

router = APIRouter(prefix="/api/trips", tags=["trips"])


def _build_member_out(
    m: models.TripMember, viewer_user_id: int, trip_owner_id: int, db: Session = None
) -> schemas.TripMemberOut:
    added_by_name = None
    if m.added_by_user and m.added_by_user_id != viewer_user_id:
        added_by_name = m.added_by_user.display_name

    # Resolve display name: use viewer's nickname if show_nickname is on
    person_name = m.person.name if m.person else "Unknown"
    if db and m.person_id:
        viewer = db.query(models.User).filter(models.User.id == viewer_user_id).first()
        if viewer and viewer.show_nickname:
            nn = db.query(models.PersonNickname).filter(
                models.PersonNickname.person_id == m.person_id,
                models.PersonNickname.viewer_user_id == viewer_user_id,
            ).first()
            if nn:
                person_name = nn.nickname

    return schemas.TripMemberOut(
        id=m.id,
        person_id=m.person_id,
        person_name=person_name,
        person_avatar_color=m.person.avatar_color if m.person else "#7c3aed",
        added_by_user_name=added_by_name,
        linked_user_id=m.linked_user_id,
        invitation_status=m.invitation_status,
    )


def _get_my_person_ids(t: models.Trip, current_user_id: int) -> set:
    """Return all person_ids that represent the current user in this trip's context."""
    # Primary: from TripMember.linked_user_id
    ids = {m.person_id for m in t.members if m.linked_user_id == current_user_id}
    # Fallback: person's own linked_user_id may have been set after TripMember creation
    for m in t.members:
        if m.linked_user_id != current_user_id and m.person and m.person.linked_user_id == current_user_id:
            ids.add(m.person_id)
    return ids


def _compute_my_spend(t: models.Trip, current_user_id: int, db: Session) -> float:
    """Net personal cost: what the user paid minus what they get back, plus what they owe others."""
    my_person_ids = _get_my_person_ids(t, current_user_id)

    # Direct DB lookup: catch persons whose Person.linked_user_id or canonical_for_user_id
    # matches the current user (handles stale TripMember.linked_user_id and trip owners
    # whose canonical Person is in splits but they have no TripMember row).
    split_person_ids = {s.person_id for p in t.payments for s in p.splits}
    if split_person_ids:
        extra = {r[0] for r in db.query(models.Person.id).filter(
            models.Person.id.in_(split_person_ids),
            or_(
                models.Person.linked_user_id == current_user_id,
                models.Person.canonical_for_user_id == current_user_id,
            ),
        ).all()}
        my_person_ids |= extra

    total = 0.0
    for payment in t.payments:
        if payment.owner_id == current_user_id:
            # User paid — their share = amount minus what others owe them
            others_owe = sum(s.amount for s in payment.splits if s.person_id not in my_person_ids)
            total += max(0.0, payment.amount - others_owe)
        else:
            # Others paid — user owes their split portion
            total += sum(s.amount for s in payment.splits if s.person_id in my_person_ids)
    return round(total, 2)


def _build_trip_out(t: models.Trip, current_user_id: int, db: Session) -> schemas.TripOut:
    is_owner = t.owner_id == current_user_id

    my_invitation_status = None
    if not is_owner:
        for m in t.members:
            if m.linked_user_id == current_user_id:
                my_invitation_status = m.invitation_status
                break

    total = sum(p.amount for p in t.payments)
    members = [_build_member_out(m, current_user_id, t.owner_id or 0, db) for m in t.members]
    owner_person_id = _get_or_create_canonical(t.owner, db).id if t.owner else 0

    return schemas.TripOut(
        id=t.id,
        name=t.name,
        destination=t.destination,
        description=t.description,
        start_date=t.start_date,
        end_date=t.end_date,
        created_at=t.created_at,
        members=members,
        total_spent=total,
        payment_count=len(t.payments),
        is_owner=is_owner,
        simplify_splits=t.simplify_splits or False,
        owner_name=t.owner.display_name if t.owner else "",
        owner_id=t.owner_id or 0,
        owner_person_id=owner_person_id,
        owner_avatar_color=t.owner.avatar_color if t.owner else "#7c3aed",
        my_invitation_status=my_invitation_status,
        my_spend=_compute_my_spend(t, current_user_id, db),
    )


def _get_accessible_trip(trip_id: int, current_user: models.User, db: Session) -> models.Trip:
    """Trip visible to owner or accepted member."""
    t = db.query(models.Trip).filter(models.Trip.id == trip_id).first()
    if not t:
        raise HTTPException(404, "Trip not found")
    if t.owner_id == current_user.id:
        return t
    member = db.query(models.TripMember).filter(
        models.TripMember.trip_id == trip_id,
        models.TripMember.linked_user_id == current_user.id,
        models.TripMember.invitation_status == "accepted",
    ).first()
    if not member:
        raise HTTPException(403, "Not authorized to access this trip")
    return t


def _get_owned_trip(trip_id: int, current_user: models.User, db: Session) -> models.Trip:
    t = db.query(models.Trip).filter(
        models.Trip.id == trip_id,
        models.Trip.owner_id == current_user.id,
    ).first()
    if not t:
        raise HTTPException(404, "Trip not found")
    return t


def _make_member(trip_id: int, person: models.Person, linked_user_id: int, added_by_user_id: int, db: Session) -> models.TripMember:
    """Create a TripMember for a PayTrack user (linked_user_id required)."""
    member = models.TripMember(
        trip_id=trip_id,
        person_id=person.id,
        added_by_user_id=added_by_user_id,
        linked_user_id=linked_user_id,
        invitation_status="pending",
        invited_at=datetime.utcnow(),
    )
    db.add(member)
    return member


def _get_or_create_canonical(user: models.User, db: Session) -> models.Person:
    """Find or create the canonical Person for a PayTrack user."""
    canonical = db.query(models.Person).filter(
        models.Person.canonical_for_user_id == user.id
    ).first()
    if not canonical:
        canonical = models.Person(
            owner_id=None,
            name=user.display_name,
            avatar_color=user.avatar_color,
            is_canonical=True,
            canonical_for_user_id=user.id,
        )
        db.add(canonical)
        db.flush()
    return canonical


# ── Invitations (must be declared before /{trip_id} to avoid route shadowing) ─

@router.get("/invitations", response_model=List[schemas.TripInvitationOut])
def list_my_invitations(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Pending trip invitations for the current user."""
    members = db.query(models.TripMember).filter(
        models.TripMember.linked_user_id == current_user.id,
        models.TripMember.invitation_status == "pending",
    ).all()
    result = []
    for m in members:
        t = m.trip
        result.append(schemas.TripInvitationOut(
            member_id=m.id,
            trip_id=t.id,
            trip_name=t.name,
            trip_destination=t.destination,
            invited_by_name=t.owner.display_name if t.owner else "Unknown",
            member_count=len(t.members),
            created_at=m.invited_at or t.created_at,
        ))
    return result


@router.post("/invitations/{member_id}/respond", status_code=200)
def respond_to_invitation(
    member_id: int,
    body: schemas.TripInvitationRespond,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    member = db.query(models.TripMember).filter(
        models.TripMember.id == member_id,
        models.TripMember.linked_user_id == current_user.id,
    ).first()
    if not member:
        raise HTTPException(404, "Invitation not found")
    if member.invitation_status != "pending":
        raise HTTPException(400, "Already responded to this invitation")
    member.invitation_status = "accepted" if body.accept else "rejected"
    member.responded_at = datetime.utcnow()
    db.commit()
    return {"status": member.invitation_status}


# ── Trips CRUD ────────────────────────────────────────────────────────────────

@router.get("", response_model=List[schemas.TripOut])
def list_trips(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    owned = db.query(models.Trip).filter(models.Trip.owner_id == current_user.id).all()

    shared_ids = [
        r[0] for r in db.query(models.TripMember.trip_id).filter(
            models.TripMember.linked_user_id == current_user.id,
            models.TripMember.invitation_status == "accepted",
        ).all()
    ]
    shared = []
    if shared_ids:
        shared = db.query(models.Trip).filter(
            models.Trip.id.in_(shared_ids),
            models.Trip.owner_id != current_user.id,
        ).all()

    all_trips = sorted(owned + shared, key=lambda t: t.created_at, reverse=True)
    return [_build_trip_out(t, current_user.id, db) for t in all_trips]


@router.post("", response_model=schemas.TripOut, status_code=201)
def create_trip(
    body: schemas.TripCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    trip = models.Trip(
        owner_id=current_user.id,
        name=body.name,
        destination=body.destination,
        description=body.description,
        start_date=body.start_date,
        end_date=body.end_date,
        simplify_splits=False,
    )
    db.add(trip)
    db.flush()

    seen: set = set()
    for username in (body.member_usernames or []):
        username = username.lower().strip().lstrip("@")
        if not username or username in seen:
            continue
        seen.add(username)
        target_user = db.query(models.User).filter(models.User.username == username).first()
        if not target_user or target_user.id == current_user.id:
            continue
        canonical = _get_or_create_canonical(target_user, db)
        _make_member(trip.id, canonical, target_user.id, current_user.id, db)

    db.commit()
    db.refresh(trip)
    return _build_trip_out(trip, current_user.id, db)


@router.get("/{trip_id}", response_model=schemas.TripOut)
def get_trip(
    trip_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return _build_trip_out(_get_accessible_trip(trip_id, current_user, db), current_user.id, db)


@router.put("/{trip_id}", response_model=schemas.TripOut)
def update_trip(
    trip_id: int,
    body: schemas.TripUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    t = _get_owned_trip(trip_id, current_user, db)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(t, k, v)
    db.commit()
    db.refresh(t)
    return _build_trip_out(t, current_user.id, db)


@router.delete("/{trip_id}", status_code=204)
def delete_trip(
    trip_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    t = _get_owned_trip(trip_id, current_user, db)
    for p in t.payments:
        p.trip_id = None
    db.flush()
    db.delete(t)
    db.commit()


@router.patch("/{trip_id}/simplify-splits", response_model=schemas.TripOut)
def toggle_simplify_splits(
    trip_id: int,
    body: schemas.TripSimplifyToggle,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    t = _get_owned_trip(trip_id, current_user, db)
    t.simplify_splits = body.simplify_splits
    db.commit()
    db.refresh(t)
    return _build_trip_out(t, current_user.id, db)


@router.get("/{trip_id}/settlements", response_model=schemas.TripSettlementsOut)
def get_settlements(
    trip_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    t = _get_accessible_trip(trip_id, current_user, db)
    split_payments = [p for p in t.payments if p.is_split and p.splits]
    if not split_payments:
        return schemas.TripSettlementsOut(has_splits=False)

    # Collect all split person ids
    all_person_ids = {s.person_id for p in split_payments for s in p.splits}
    persons = {}
    if all_person_ids:
        persons = {p.id: p for p in db.query(models.Person).filter(
            models.Person.id.in_(all_person_ids)
        ).all()}

    # Map linked_user_id → person name so payers who are trip members get correct label
    user_to_person_name: dict[int, str] = {}
    for m in t.members:
        if m.linked_user_id:
            user_to_person_name[m.linked_user_id] = m.person.name

    def payer_name(payment: models.Payment) -> str:
        if payment.owner_id and payment.owner_id in user_to_person_name:
            return user_to_person_name[payment.owner_id]
        return payment.owner.display_name if payment.owner else "Unknown"

    net: dict[str, float] = {}
    basic: list[schemas.SettlementTransaction] = []

    for payment in split_payments:
        p_name = payer_name(payment)
        for split in payment.splits:
            remainder = round(split.amount - (split.settled_amount or 0.0), 2)
            if remainder < 0.01:
                continue
            d_name = persons[split.person_id].name if split.person_id in persons else "Unknown"
            if d_name == p_name:
                continue
            basic.append(schemas.SettlementTransaction(
                from_name=d_name, to_name=p_name, amount=remainder
            ))
            net[d_name] = net.get(d_name, 0.0) - remainder
            net[p_name] = net.get(p_name, 0.0) + remainder

    if not basic:
        return schemas.TripSettlementsOut(has_splits=True, basic=[], simplified=[], net_balances=[])

    # Greedy debt simplification
    debtors = [[name, -amt] for name, amt in net.items() if amt < -0.005]
    creditors = [[name, amt] for name, amt in net.items() if amt > 0.005]
    debtors.sort(key=lambda x: -x[1])
    creditors.sort(key=lambda x: -x[1])

    simplified: list[schemas.SettlementTransaction] = []
    di = ci = 0
    while di < len(debtors) and ci < len(creditors):
        d_name, d_amt = debtors[di]
        c_name, c_amt = creditors[ci]
        settle = round(min(d_amt, c_amt), 2)
        simplified.append(schemas.SettlementTransaction(
            from_name=d_name, to_name=c_name, amount=settle
        ))
        debtors[di][1] = round(d_amt - settle, 2)
        creditors[ci][1] = round(c_amt - settle, 2)
        if debtors[di][1] < 0.005:
            di += 1
        if creditors[ci][1] < 0.005:
            ci += 1

    net_balances = [
        schemas.NetBalance(name=name, amount=round(amt, 2))
        for name, amt in sorted(net.items(), key=lambda x: -abs(x[1]))
        if abs(amt) > 0.005
    ]

    return schemas.TripSettlementsOut(
        basic=basic,
        simplified=simplified,
        net_balances=net_balances,
        has_splits=True,
    )


@router.get("/{trip_id}/my-spend-breakdown", response_model=schemas.MySpendBreakdownOut)
def get_my_spend_breakdown(
    trip_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Per-payment breakdown of the current user's share in a trip."""
    t = _get_accessible_trip(trip_id, current_user, db)
    my_person_ids = _get_my_person_ids(t, current_user.id)

    # Also catch persons in splits whose linked_user_id or canonical_for_user_id matches
    # (handles stale TripMember.linked_user_id and trip owners with no TripMember row).
    split_person_ids = {s.person_id for p in t.payments for s in p.splits}
    if split_person_ids:
        extra = {r[0] for r in db.query(models.Person.id).filter(
            models.Person.id.in_(split_person_ids),
            or_(
                models.Person.linked_user_id == current_user.id,
                models.Person.canonical_for_user_id == current_user.id,
            ),
        ).all()}
        my_person_ids |= extra

    items: List[schemas.MySpendBreakdownItem] = []
    total = 0.0

    for payment in sorted(t.payments, key=lambda p: p.date, reverse=True):
        paid_by_me = payment.owner_id == current_user.id
        payer_name = payment.owner.display_name if payment.owner else "Unknown"

        if paid_by_me:
            others_owe = sum(s.amount for s in payment.splits if s.person_id not in my_person_ids)
            my_share = max(0.0, payment.amount - others_owe)
        else:
            my_share = sum(s.amount for s in payment.splits if s.person_id in my_person_ids)

        # Include all payments I paid, plus any where I have a share
        if paid_by_me or my_share > 0:
            items.append(schemas.MySpendBreakdownItem(
                payment_id=payment.id,
                description=payment.description,
                total_amount=round(payment.amount, 2),
                payer_name=payer_name,
                paid_by_me=paid_by_me,
                my_share=round(my_share, 2),
                date=payment.date,
            ))
            total += my_share

    return schemas.MySpendBreakdownOut(items=items, total_my_spend=round(total, 2))


@router.get("/{trip_id}/member-spend", response_model=schemas.MemberSpendOut)
def get_member_spend(
    trip_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Per-member total paid and net position across all trip payments."""
    t = _get_accessible_trip(trip_id, current_user, db)

    # user_id → display name (for matching payers)
    user_to_name: dict[int, str] = {}
    if t.owner:
        user_to_name[t.owner_id] = t.owner.display_name
    for m in t.members:
        if m.linked_user_id and m.person:
            user_to_name[m.linked_user_id] = m.person.name

    # person_id → name (for split debtors)
    all_person_ids = {s.person_id for p in t.payments for s in p.splits}
    person_name_map: dict[int, str] = {}
    if all_person_ids:
        persons = db.query(models.Person).filter(models.Person.id.in_(all_person_ids)).all()
        person_name_map = {p.id: p.name for p in persons}

    paid_map: dict[str, float] = {}
    net: dict[str, float] = {}

    for payment in t.payments:
        p_name = user_to_name.get(payment.owner_id) or (payment.owner.display_name if payment.owner else "Unknown")
        paid_map[p_name] = paid_map.get(p_name, 0.0) + payment.amount

        if not payment.is_split or not payment.splits:
            continue
        for split in payment.splits:
            remainder = round(split.amount - (split.settled_amount or 0.0), 2)
            if remainder < 0.01:
                continue
            d_name = person_name_map.get(split.person_id, "Unknown")
            if d_name == p_name:
                continue
            net[d_name] = net.get(d_name, 0.0) - remainder
            net[p_name] = net.get(p_name, 0.0) + remainder

    all_names = set(paid_map.keys()) | set(net.keys())
    items = sorted(
        [
            schemas.MemberSpendItem(
                name=name,
                total_paid=round(paid_map.get(name, 0.0), 2),
                net_position=round(net.get(name, 0.0), 2),
            )
            for name in all_names
        ],
        key=lambda x: -x.total_paid,
    )

    return schemas.MemberSpendOut(
        items=items,
        total_trip_spend=round(sum(p.amount for p in t.payments), 2),
    )


@router.post("/{trip_id}/leave", status_code=204)
def leave_trip(
    trip_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Non-owner member leaves a trip."""
    trip = db.query(models.Trip).filter(models.Trip.id == trip_id).first()
    if not trip:
        raise HTTPException(404, "Trip not found")
    if trip.owner_id == current_user.id:
        raise HTTPException(400, "Trip owner cannot leave — delete the trip instead")
    member = db.query(models.TripMember).filter(
        models.TripMember.trip_id == trip_id,
        models.TripMember.linked_user_id == current_user.id,
    ).first()
    if not member:
        raise HTTPException(404, "You are not a member of this trip")
    db.delete(member)
    db.commit()


@router.post("/{trip_id}/members", response_model=schemas.TripMemberOut, status_code=201)
def add_member(
    trip_id: int,
    body: schemas.TripMemberAdd,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    t = _get_owned_trip(trip_id, current_user, db)
    username = body.username.lower().strip().lstrip("@")
    target_user = db.query(models.User).filter(models.User.username == username).first()
    if not target_user:
        raise HTTPException(404, f"No PayTrack user found with username @{username}")
    if target_user.id == current_user.id:
        raise HTTPException(400, "You cannot add yourself as a member")
    # Check already a member
    existing = db.query(models.TripMember).filter(
        models.TripMember.trip_id == trip_id,
        models.TripMember.linked_user_id == target_user.id,
    ).first()
    if existing:
        raise HTTPException(400, "This user is already a member of the trip")
    canonical = _get_or_create_canonical(target_user, db)
    member = _make_member(trip_id, canonical, target_user.id, current_user.id, db)
    db.commit()
    db.refresh(member)
    return _build_member_out(member, current_user.id, t.owner_id or 0, db)


@router.delete("/{trip_id}/members/{person_id}", status_code=204)
def remove_member(
    trip_id: int,
    person_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _get_owned_trip(trip_id, current_user, db)
    member = db.query(models.TripMember).filter(
        models.TripMember.trip_id == trip_id,
        models.TripMember.person_id == person_id,
    ).first()
    if not member:
        raise HTTPException(404, "Member not found")
    db.delete(member)
    db.commit()
