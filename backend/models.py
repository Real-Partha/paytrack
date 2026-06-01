from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, ForeignKey, Text, LargeBinary
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database import Base


class Person(Base):
    __tablename__ = "people"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    phone = Column(String, nullable=True)
    email = Column(String, nullable=True)
    avatar_color = Column(String, default="#7c3aed")
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    splits = relationship("PaymentSplit", back_populates="person")
    trip_memberships = relationship("TripMember", back_populates="person")


class PaymentMethod(Base):
    __tablename__ = "payment_methods"
    id = Column(Integer, primary_key=True, index=True)
    type = Column(String, nullable=False)
    name = Column(String, nullable=False)
    upi_id = Column(String, nullable=True)
    card_last4 = Column(String(4), nullable=True)
    card_type = Column(String, nullable=True)
    bank_name = Column(String, nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    payments = relationship("Payment", back_populates="payment_method")


class Category(Base):
    __tablename__ = "categories"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    icon = Column(String, default="💰")
    color = Column(String, default="#7c3aed")
    is_default = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    payments = relationship("Payment", back_populates="category")


class Trip(Base):
    __tablename__ = "trips"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    destination = Column(String, nullable=True)
    description = Column(Text, nullable=True)
    start_date = Column(DateTime(timezone=True), nullable=True)
    end_date = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    members = relationship("TripMember", back_populates="trip", cascade="all, delete-orphan")
    payments = relationship("Payment", back_populates="trip")


class TripMember(Base):
    __tablename__ = "trip_members"
    id = Column(Integer, primary_key=True, index=True)
    trip_id = Column(Integer, ForeignKey("trips.id"), nullable=False)
    person_id = Column(Integer, ForeignKey("people.id"), nullable=False)

    trip = relationship("Trip", back_populates="members")
    person = relationship("Person", back_populates="trip_memberships")


class Payment(Base):
    __tablename__ = "payments"
    id = Column(Integer, primary_key=True, index=True)
    amount = Column(Float, nullable=False)
    description = Column(String, nullable=False)
    merchant = Column(String, nullable=True)
    date = Column(DateTime(timezone=True), nullable=False)
    category_id = Column(Integer, ForeignKey("categories.id"), nullable=True)
    payment_method_id = Column(Integer, ForeignKey("payment_methods.id"), nullable=True)
    trip_id = Column(Integer, ForeignKey("trips.id"), nullable=True)
    bill_image_path = Column(String, nullable=True)
    bill_content = Column(LargeBinary, nullable=True)   # PDF bytes stored directly in DB
    bill_content_type = Column(String, nullable=True)   # e.g. "application/pdf"
    notes = Column(Text, nullable=True)
    is_split = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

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
    is_settled = Column(Boolean, default=False)
    settled_at = Column(DateTime(timezone=True), nullable=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    payment = relationship("Payment", back_populates="splits")
    person = relationship("Person", back_populates="splits")
