from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


# ── Auth ─────────────────────────────────────────────────────────────────────
class GoogleAuthRequest(BaseModel):
    credential: str  # Google ID token from @react-oauth/google


class OtpSendRequest(BaseModel):
    email: str
    flow: str  # "signup" | "login"


class OtpSendResponse(BaseModel):
    message: str
    is_new_user: bool


class OtpVerifyLoginRequest(BaseModel):
    email: str
    otp: str


class OtpSignupRequest(BaseModel):
    email: str
    otp: str
    display_name: str
    username: str


class UserOut(BaseModel):
    id: int
    email: str
    username: str
    display_name: str
    avatar_url: Optional[str] = None
    avatar_color: str
    show_nickname: bool = False
    created_at: datetime

    model_config = {"from_attributes": True}


class UserPublicOut(BaseModel):
    id: int
    username: str
    display_name: str
    avatar_url: Optional[str] = None
    avatar_color: str

    model_config = {"from_attributes": True}


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class UpdateProfileRequest(BaseModel):
    display_name: Optional[str] = None
    username: Optional[str] = None
    avatar_color: Optional[str] = None
    show_nickname: Optional[bool] = None


class UsernameCheckOut(BaseModel):
    available: bool
    username: str


# ── Person ──────────────────────────────────────────────────────────────────
class PersonBase(BaseModel):
    name: str
    phone: Optional[str] = None
    email: Optional[str] = None
    avatar_color: Optional[str] = "#7c3aed"
    notes: Optional[str] = None


class PersonCreate(PersonBase):
    pass


class PersonUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    avatar_color: Optional[str] = None
    notes: Optional[str] = None


class PersonOut(PersonBase):
    id: int
    created_at: datetime
    total_owed: Optional[float] = 0.0  # what this person owes the current user (unsettled)
    i_owe: Optional[float] = 0.0  # what the current user owes this person (unsettled)
    net_balance: Optional[float] = 0.0  # total_owed - i_owe; positive = they owe you, negative = you owe them
    linked_user_id: Optional[int] = None
    linked_user: Optional[UserPublicOut] = None
    is_canonical: bool = False
    canonical_for_user_id: Optional[int] = None
    nickname: Optional[str] = None

    model_config = {"from_attributes": True}


class AddContactRequest(BaseModel):
    username: str


class NicknameRequest(BaseModel):
    nickname: Optional[str] = None


# ── PaymentMethod ────────────────────────────────────────────────────────────
class PaymentMethodBase(BaseModel):
    type: str  # UPI | CARD | CASH | NETBANKING
    name: str
    upi_id: Optional[str] = None
    card_last4: Optional[str] = None
    card_type: Optional[str] = None
    bank_name: Optional[str] = None
    is_active: Optional[bool] = True


class PaymentMethodCreate(PaymentMethodBase):
    pass


class PaymentMethodUpdate(BaseModel):
    name: Optional[str] = None
    upi_id: Optional[str] = None
    card_last4: Optional[str] = None
    card_type: Optional[str] = None
    bank_name: Optional[str] = None
    is_active: Optional[bool] = None


class PaymentMethodOut(PaymentMethodBase):
    id: int
    created_at: datetime

    model_config = {"from_attributes": True}


# ── Category ─────────────────────────────────────────────────────────────────
class CategoryBase(BaseModel):
    name: str
    icon: Optional[str] = "💰"
    color: Optional[str] = "#7c3aed"
    is_default: Optional[bool] = False


class CategoryCreate(CategoryBase):
    pass


class CategoryUpdate(BaseModel):
    name: Optional[str] = None
    icon: Optional[str] = None
    color: Optional[str] = None


class CategoryOut(CategoryBase):
    id: int
    created_at: datetime
    total_spent: Optional[float] = 0.0

    model_config = {"from_attributes": True}


# ── PaymentSplit ─────────────────────────────────────────────────────────────
class SplitInput(BaseModel):
    person_id: int
    amount: float
    notes: Optional[str] = None


class SplitOut(BaseModel):
    id: int
    payment_id: int
    person_id: int
    person_name: str
    person_avatar_color: str
    amount: float
    settled_amount: float = 0.0
    remaining: float = 0.0
    is_settled: bool
    settled_at: Optional[datetime] = None
    notes: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class SplitSettleUpdate(BaseModel):
    is_settled: bool


# ── Payment ───────────────────────────────────────────────────────────────────
class PaymentCreate(BaseModel):
    amount: float
    description: str
    merchant: Optional[str] = None
    date: datetime
    category_id: Optional[int] = None
    payment_method_id: Optional[int] = None
    trip_id: Optional[int] = None
    notes: Optional[str] = None
    is_split: Optional[bool] = False
    splits: Optional[List[SplitInput]] = []


class PaymentUpdate(BaseModel):
    amount: Optional[float] = None
    description: Optional[str] = None
    merchant: Optional[str] = None
    date: Optional[datetime] = None
    category_id: Optional[int] = None
    payment_method_id: Optional[int] = None
    trip_id: Optional[int] = None
    notes: Optional[str] = None
    is_split: Optional[bool] = None
    splits: Optional[List[SplitInput]] = None


class PaymentOut(BaseModel):
    id: int
    amount: float
    description: str
    merchant: Optional[str] = None
    date: datetime
    category_id: Optional[int] = None
    category_name: Optional[str] = None
    category_icon: Optional[str] = None
    category_color: Optional[str] = None
    payment_method_id: Optional[int] = None
    payment_method_name: Optional[str] = None
    payment_method_type: Optional[str] = None
    trip_id: Optional[int] = None
    trip_name: Optional[str] = None
    bill_image_path: Optional[str] = None
    notes: Optional[str] = None
    is_split: bool
    splits: List[SplitOut] = []
    paid_by_me: bool = True  # False when trip member views another user's payment
    payer_name: Optional[str] = None  # display name of the person who paid
    created_at: datetime
    updated_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


# ── Trip ──────────────────────────────────────────────────────────────────────
class TripMemberOut(BaseModel):
    id: int
    person_id: int
    person_name: str
    person_avatar_color: str
    added_by_user_name: Optional[str] = None
    linked_user_id: Optional[int] = None
    invitation_status: str = "none"  # none | pending | accepted | rejected

    model_config = {"from_attributes": True}


class TripMemberAdd(BaseModel):
    username: str


class TripCreate(BaseModel):
    name: str
    destination: Optional[str] = None
    description: Optional[str] = None
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None
    member_usernames: Optional[List[str]] = []


class TripUpdate(BaseModel):
    name: Optional[str] = None
    destination: Optional[str] = None
    description: Optional[str] = None
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None


class TripSimplifyToggle(BaseModel):
    simplify_splits: bool


class TripOut(BaseModel):
    id: int
    name: str
    destination: Optional[str] = None
    description: Optional[str] = None
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None
    created_at: datetime
    members: List[TripMemberOut] = []
    total_spent: float = 0.0
    payment_count: int = 0
    is_owner: bool = True
    simplify_splits: bool = False
    owner_name: str = ""
    owner_id: int = 0
    owner_person_id: int = 0
    owner_avatar_color: str = "#7c3aed"
    my_invitation_status: Optional[str] = None
    my_spend: float = 0.0  # current user's net personal cost in this trip

    model_config = {"from_attributes": True}


class TripInvitationOut(BaseModel):
    member_id: int
    trip_id: int
    trip_name: str
    trip_destination: Optional[str] = None
    invited_by_name: str
    member_count: int
    created_at: datetime


class TripInvitationRespond(BaseModel):
    accept: bool


class SettlementTransaction(BaseModel):
    from_name: str
    to_name: str
    amount: float


class NetBalance(BaseModel):
    name: str
    amount: float  # positive = is owed, negative = owes


class TripSettlementsOut(BaseModel):
    basic: List[SettlementTransaction] = []
    simplified: List[SettlementTransaction] = []
    net_balances: List[NetBalance] = []
    has_splits: bool = False


# ── Analytics ─────────────────────────────────────────────────────────────────
class OverviewStats(BaseModel):
    total_this_month: float
    total_last_month: float
    total_pending_owed: float
    total_i_owe: float = 0.0
    net_position: float = 0.0
    payments_this_month: int
    largest_payment: float
    total_all_time: float
    net_spend_this_month: float = 0.0


class CategorySpend(BaseModel):
    category_id: Optional[int]
    category_name: str
    category_icon: str
    category_color: str
    total: float
    count: int


class TimeSeriesPoint(BaseModel):
    date: str
    amount: float


class PaymentMethodSpend(BaseModel):
    method_id: Optional[int]
    method_name: str
    method_type: str
    total: float
    count: int


class PersonOwed(BaseModel):
    person_id: int
    person_name: str
    person_avatar_color: str
    total_owed: float
    unsettled_count: int


# ── My Spend Breakdown ────────────────────────────────────────────────────────
class MySpendBreakdownItem(BaseModel):
    payment_id: int
    description: str
    total_amount: float
    payer_name: str
    paid_by_me: bool
    my_share: float
    date: datetime


class MySpendBreakdownOut(BaseModel):
    items: List[MySpendBreakdownItem] = []
    total_my_spend: float = 0.0


# ── Member Spend Summary ──────────────────────────────────────────────────────
class MemberSpendItem(BaseModel):
    name: str
    total_paid: float
    net_position: float  # positive = owed money back, negative = owes others


class MemberSpendOut(BaseModel):
    items: List[MemberSpendItem] = []
    total_trip_spend: float = 0.0


# ── Settlement ───────────────────────────────────────────────────────────────
class SettlementCreate(BaseModel):
    person_id: int
    amount: float
    direction: str  # "i_paid" | "they_paid"
    notes: Optional[str] = None


class SettlementOut(BaseModel):
    id: int
    from_user_id: int
    from_user_name: str
    to_user_id: int
    to_user_name: str
    amount: float
    notes: Optional[str] = None
    splits_settled: int = 0
    created_at: datetime


class PersonIOwe(BaseModel):
    person_id: int
    person_name: str
    person_avatar_color: str
    total_i_owe: float
    unsettled_count: int
