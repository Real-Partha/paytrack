from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, ForeignKey, Text, LargeBinary, UniqueConstraint
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database import Base


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, nullable=False, index=True)
    google_id = Column(String, unique=True, nullable=True, index=True)
    # hashed_password is nullable — reserved for email/password auth added later
    hashed_password = Column(String, nullable=True)
    display_name = Column(String, nullable=False)
    username = Column(String, unique=True, nullable=False, index=True)
    avatar_url = Column(String, nullable=True)
    avatar_color = Column(String, default="#7c3aed")
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    show_nickname = Column(Boolean, nullable=False, default=False)

    payments = relationship("Payment", back_populates="owner")
    people = relationship("Person", foreign_keys="Person.owner_id", back_populates="owner")
    payment_methods = relationship("PaymentMethod", back_populates="owner")
    categories = relationship("Category", back_populates="owner")
    trips = relationship("Trip", back_populates="owner")


class Person(Base):
    __tablename__ = "people"
    id = Column(Integer, primary_key=True, index=True)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    name = Column(String, nullable=False)
    phone = Column(String, nullable=True)
    email = Column(String, nullable=True)
    avatar_color = Column(String, default="#7c3aed")
    notes = Column(Text, nullable=True)
    linked_user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    # Canonical persons represent PayTrack users (owner_id=NULL, is_canonical=True)
    is_canonical = Column(Boolean, nullable=False, default=False)
    canonical_for_user_id = Column(Integer, ForeignKey("users.id"), nullable=True, unique=True, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    owner = relationship("User", foreign_keys=[owner_id], back_populates="people")
    linked_user = relationship("User", foreign_keys=[linked_user_id])
    canonical_user = relationship("User", foreign_keys=[canonical_for_user_id])
    splits = relationship("PaymentSplit", back_populates="person")
    trip_memberships = relationship("TripMember", back_populates="person")
    nicknames = relationship("PersonNickname", back_populates="person", cascade="all, delete-orphan")


class PersonNickname(Base):
    __tablename__ = "person_nicknames"
    id = Column(Integer, primary_key=True, index=True)
    viewer_user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    person_id = Column(Integer, ForeignKey("people.id"), nullable=False, index=True)
    nickname = Column(String, nullable=False)
    __table_args__ = (UniqueConstraint("viewer_user_id", "person_id", name="uq_nickname_viewer_person"),)

    viewer = relationship("User", foreign_keys=[viewer_user_id])
    person = relationship("Person", back_populates="nicknames")


class UserContact(Base):
    __tablename__ = "user_contacts"
    id = Column(Integer, primary_key=True, index=True)
    owner_user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    canonical_person_id = Column(Integer, ForeignKey("people.id"), nullable=False, index=True)
    __table_args__ = (UniqueConstraint("owner_user_id", "canonical_person_id", name="uq_contact_owner_person"),)

    owner = relationship("User", foreign_keys=[owner_user_id])
    person = relationship("Person", foreign_keys=[canonical_person_id])


class PaymentMethod(Base):
    __tablename__ = "payment_methods"
    id = Column(Integer, primary_key=True, index=True)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    type = Column(String, nullable=False)
    name = Column(String, nullable=False)
    upi_id = Column(String, nullable=True)
    card_last4 = Column(String(4), nullable=True)
    card_type = Column(String, nullable=True)
    bank_name = Column(String, nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    owner = relationship("User", back_populates="payment_methods")
    payments = relationship("Payment", back_populates="payment_method")


class Category(Base):
    __tablename__ = "categories"
    id = Column(Integer, primary_key=True, index=True)
    # owner_id = NULL means global/default category visible to all users
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    name = Column(String, nullable=False)
    icon = Column(String, default="💰")
    color = Column(String, default="#7c3aed")
    is_default = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    owner = relationship("User", back_populates="categories")
    payments = relationship("Payment", back_populates="category")


class Trip(Base):
    __tablename__ = "trips"
    id = Column(Integer, primary_key=True, index=True)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    name = Column(String, nullable=False)
    destination = Column(String, nullable=True)
    description = Column(Text, nullable=True)
    start_date = Column(DateTime(timezone=True), nullable=True)
    end_date = Column(DateTime(timezone=True), nullable=True)
    simplify_splits = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    owner = relationship("User", back_populates="trips")
    members = relationship("TripMember", back_populates="trip", cascade="all, delete-orphan")
    payments = relationship("Payment", back_populates="trip")


class TripMember(Base):
    __tablename__ = "trip_members"
    id = Column(Integer, primary_key=True, index=True)
    trip_id = Column(Integer, ForeignKey("trips.id"), nullable=False)
    person_id = Column(Integer, ForeignKey("people.id"), nullable=False)
    # Who added this member (always set)
    added_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    # If the person is a PayTrack user — their user id
    linked_user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    # none | pending | accepted | rejected
    invitation_status = Column(String, default="none")
    invited_at = Column(DateTime(timezone=True), nullable=True)
    responded_at = Column(DateTime(timezone=True), nullable=True)

    trip = relationship("Trip", back_populates="members")
    person = relationship("Person", back_populates="trip_memberships")
    added_by_user = relationship("User", foreign_keys=[added_by_user_id])
    linked_user = relationship("User", foreign_keys=[linked_user_id])


class Payment(Base):
    __tablename__ = "payments"
    id = Column(Integer, primary_key=True, index=True)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    amount = Column(Float, nullable=False)
    description = Column(String, nullable=False)
    merchant = Column(String, nullable=True)
    date = Column(DateTime(timezone=True), nullable=False)
    category_id = Column(Integer, ForeignKey("categories.id"), nullable=True)
    payment_method_id = Column(Integer, ForeignKey("payment_methods.id"), nullable=True)
    trip_id = Column(Integer, ForeignKey("trips.id"), nullable=True)
    bill_image_path = Column(String, nullable=True)
    bill_content = Column(LargeBinary, nullable=True)
    bill_content_type = Column(String, nullable=True)
    notes = Column(Text, nullable=True)
    is_split = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    owner = relationship("User", back_populates="payments")
    category = relationship("Category", back_populates="payments")
    payment_method = relationship("PaymentMethod", back_populates="payments")
    trip = relationship("Trip", back_populates="payments")
    splits = relationship("PaymentSplit", back_populates="payment", cascade="all, delete-orphan")


class PaymentSplit(Base):
    __tablename__ = "payment_splits"
    id = Column(Integer, primary_key=True, index=True)
    payment_id = Column(Integer, ForeignKey("payments.id"), nullable=False)
    person_id = Column(Integer, ForeignKey("people.id"), nullable=False)
    amount = Column(Float, nullable=False)
    settled_amount = Column(Float, default=0.0, nullable=False)
    is_settled = Column(Boolean, default=False)
    settled_at = Column(DateTime(timezone=True), nullable=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    payment = relationship("Payment", back_populates="splits")
    person = relationship("Person", back_populates="splits")


class Settlement(Base):
    __tablename__ = "settlements"
    id = Column(Integer, primary_key=True, index=True)
    from_user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    to_user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    amount = Column(Float, nullable=False)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    from_user = relationship("User", foreign_keys=[from_user_id])
    to_user = relationship("User", foreign_keys=[to_user_id])
