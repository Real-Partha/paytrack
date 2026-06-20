import os
from dotenv import load_dotenv

load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from database import engine, DATABASE_URL
import models
from routers import payments, people, payment_methods, categories, analytics, trips, users, settlements
from routers.auth import router as auth_router

models.Base.metadata.create_all(bind=engine)


def _migrate():
    """Add columns introduced after the initial schema (non-destructive, idempotent)."""
    from sqlalchemy import text
    with engine.connect() as conn:
        if DATABASE_URL.startswith("sqlite"):
            def _cols(table):
                return {row[1] for row in conn.execute(text(f"PRAGMA table_info({table})")).fetchall()}

            pay_cols = _cols("payments")
            if "trip_id" not in pay_cols:
                conn.execute(text("ALTER TABLE payments ADD COLUMN trip_id INTEGER REFERENCES trips(id)"))
            if "bill_content" not in pay_cols:
                conn.execute(text("ALTER TABLE payments ADD COLUMN bill_content BLOB"))
            if "bill_content_type" not in pay_cols:
                conn.execute(text("ALTER TABLE payments ADD COLUMN bill_content_type VARCHAR"))
            if "owner_id" not in pay_cols:
                conn.execute(text("ALTER TABLE payments ADD COLUMN owner_id INTEGER"))

            if "owner_id" not in _cols("people"):
                conn.execute(text("ALTER TABLE people ADD COLUMN owner_id INTEGER"))
            if "linked_user_id" not in _cols("people"):
                conn.execute(text("ALTER TABLE people ADD COLUMN linked_user_id INTEGER"))
            if "is_canonical" not in _cols("people"):
                conn.execute(text("ALTER TABLE people ADD COLUMN is_canonical BOOLEAN NOT NULL DEFAULT 0"))
            if "canonical_for_user_id" not in _cols("people"):
                conn.execute(text("ALTER TABLE people ADD COLUMN canonical_for_user_id INTEGER REFERENCES users(id)"))
            if "show_nickname" not in _cols("users"):
                conn.execute(text("ALTER TABLE users ADD COLUMN show_nickname BOOLEAN NOT NULL DEFAULT 0"))
            if "owner_id" not in _cols("payment_methods"):
                conn.execute(text("ALTER TABLE payment_methods ADD COLUMN owner_id INTEGER"))
            if "owner_id" not in _cols("categories"):
                conn.execute(text("ALTER TABLE categories ADD COLUMN owner_id INTEGER"))
            if "owner_id" not in _cols("trips"):
                conn.execute(text("ALTER TABLE trips ADD COLUMN owner_id INTEGER"))
            if "simplify_splits" not in _cols("trips"):
                conn.execute(text("ALTER TABLE trips ADD COLUMN simplify_splits BOOLEAN DEFAULT 0"))

            tm_cols = _cols("trip_members")
            if "added_by_user_id" not in tm_cols:
                conn.execute(text("ALTER TABLE trip_members ADD COLUMN added_by_user_id INTEGER"))
            if "linked_user_id" not in tm_cols:
                conn.execute(text("ALTER TABLE trip_members ADD COLUMN linked_user_id INTEGER"))
            if "invitation_status" not in tm_cols:
                conn.execute(text("ALTER TABLE trip_members ADD COLUMN invitation_status VARCHAR DEFAULT 'none'"))
            if "invited_at" not in tm_cols:
                conn.execute(text("ALTER TABLE trip_members ADD COLUMN invited_at DATETIME"))
            if "responded_at" not in tm_cols:
                conn.execute(text("ALTER TABLE trip_members ADD COLUMN responded_at DATETIME"))

            # Settlements table
            existing_tables = {row[0] for row in conn.execute(text("SELECT name FROM sqlite_master WHERE type='table'")).fetchall()}
            if "settlements" not in existing_tables:
                conn.execute(text("""
                    CREATE TABLE settlements (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        from_user_id INTEGER NOT NULL REFERENCES users(id),
                        to_user_id INTEGER NOT NULL REFERENCES users(id),
                        amount REAL NOT NULL,
                        notes TEXT,
                        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                    )
                """))

            # Partial settlement support
            split_cols = _cols("payment_splits")
            if "settled_amount" not in split_cols:
                conn.execute(text("ALTER TABLE payment_splits ADD COLUMN settled_amount REAL NOT NULL DEFAULT 0.0"))
                conn.execute(text("UPDATE payment_splits SET settled_amount = amount WHERE is_settled = 1"))
        else:
            # PostgreSQL — IF NOT EXISTS is safe to run on every startup
            conn.execute(text("ALTER TABLE payments ADD COLUMN IF NOT EXISTS bill_content BYTEA"))
            conn.execute(text("ALTER TABLE payments ADD COLUMN IF NOT EXISTS bill_content_type VARCHAR"))
            conn.execute(text("ALTER TABLE payments ADD COLUMN IF NOT EXISTS owner_id INTEGER REFERENCES users(id)"))
            conn.execute(text("ALTER TABLE people ADD COLUMN IF NOT EXISTS owner_id INTEGER REFERENCES users(id)"))
            conn.execute(text("ALTER TABLE people ADD COLUMN IF NOT EXISTS linked_user_id INTEGER REFERENCES users(id)"))
            conn.execute(text("ALTER TABLE people ADD COLUMN IF NOT EXISTS is_canonical BOOLEAN NOT NULL DEFAULT FALSE"))
            conn.execute(text("ALTER TABLE people ADD COLUMN IF NOT EXISTS canonical_for_user_id INTEGER REFERENCES users(id)"))
            conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS show_nickname BOOLEAN NOT NULL DEFAULT FALSE"))
            conn.execute(text("ALTER TABLE payment_methods ADD COLUMN IF NOT EXISTS owner_id INTEGER REFERENCES users(id)"))
            conn.execute(text("ALTER TABLE categories ADD COLUMN IF NOT EXISTS owner_id INTEGER REFERENCES users(id)"))
            conn.execute(text("ALTER TABLE trips ADD COLUMN IF NOT EXISTS owner_id INTEGER REFERENCES users(id)"))
            conn.execute(text("ALTER TABLE trips ADD COLUMN IF NOT EXISTS simplify_splits BOOLEAN DEFAULT FALSE"))
            conn.execute(text("ALTER TABLE trip_members ADD COLUMN IF NOT EXISTS added_by_user_id INTEGER REFERENCES users(id)"))
            conn.execute(text("ALTER TABLE trip_members ADD COLUMN IF NOT EXISTS linked_user_id INTEGER REFERENCES users(id)"))
            conn.execute(text("ALTER TABLE trip_members ADD COLUMN IF NOT EXISTS invitation_status VARCHAR DEFAULT 'none'"))
            conn.execute(text("ALTER TABLE trip_members ADD COLUMN IF NOT EXISTS invited_at TIMESTAMP WITH TIME ZONE"))
            conn.execute(text("ALTER TABLE trip_members ADD COLUMN IF NOT EXISTS responded_at TIMESTAMP WITH TIME ZONE"))

            # Settlements table
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS settlements (
                    id SERIAL PRIMARY KEY,
                    from_user_id INTEGER NOT NULL REFERENCES users(id),
                    to_user_id INTEGER NOT NULL REFERENCES users(id),
                    amount DOUBLE PRECISION NOT NULL,
                    notes TEXT,
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
                )
            """))

            # Partial settlement support
            conn.execute(text("ALTER TABLE payment_splits ADD COLUMN IF NOT EXISTS settled_amount DOUBLE PRECISION NOT NULL DEFAULT 0.0"))
            conn.execute(text("UPDATE payment_splits SET settled_amount = amount WHERE is_settled = TRUE AND settled_amount = 0"))
        conn.commit()


_migrate()


def _reconcile_canonical_persons():
    """
    One-time (idempotent) data migration:
    1. Create a canonical Person for every registered User (if missing).
    2. Merge any local Person entries already linked_user_id → canonical; re-point splits & trip_members.
    3. Ensure TripMember.person_id points to canonical Person for its linked_user_id.
    4. Remove TripMembers with no linked_user_id (non-PayTrack members).
    """
    from database import SessionLocal
    from sqlalchemy import text as _t
    db = SessionLocal()
    try:
        users = db.query(models.User).all()
        canonical_map: dict[int, models.Person] = {}  # user_id → canonical Person

        # Step 1 — create canonical Persons
        for user in users:
            existing = db.query(models.Person).filter(
                models.Person.canonical_for_user_id == user.id
            ).first()
            if not existing:
                p = models.Person(
                    owner_id=None,
                    name=user.display_name,
                    avatar_color=user.avatar_color,
                    is_canonical=True,
                    canonical_for_user_id=user.id,
                )
                db.add(p)
                db.flush()
                canonical_map[user.id] = p
            else:
                # Keep name in sync
                if existing.name != user.display_name:
                    existing.name = user.display_name
                if existing.avatar_color != user.avatar_color:
                    existing.avatar_color = user.avatar_color
                existing.is_canonical = True
                canonical_map[user.id] = existing
        db.flush()

        # Step 2 — merge linked local Persons into canonical
        linked_persons = db.query(models.Person).filter(
            models.Person.linked_user_id.isnot(None),
            models.Person.is_canonical == False,
        ).all()
        for old_person in linked_persons:
            canonical = canonical_map.get(old_person.linked_user_id)
            if not canonical or canonical.id == old_person.id:
                continue
            # Re-point splits
            db.query(models.PaymentSplit).filter(
                models.PaymentSplit.person_id == old_person.id
            ).update({"person_id": canonical.id}, synchronize_session=False)
            # Re-point trip_members
            db.query(models.TripMember).filter(
                models.TripMember.person_id == old_person.id
            ).update({"person_id": canonical.id}, synchronize_session=False)
            # Create UserContact so they stay in owner's people list
            if old_person.owner_id:
                exists = db.query(models.UserContact).filter(
                    models.UserContact.owner_user_id == old_person.owner_id,
                    models.UserContact.canonical_person_id == canonical.id,
                ).first()
                if not exists:
                    db.add(models.UserContact(
                        owner_user_id=old_person.owner_id,
                        canonical_person_id=canonical.id,
                    ))
            db.flush()
            db.delete(old_person)
        db.flush()

        # Step 3 — fix any TripMember.person_id still pointing to wrong Person
        trip_members = db.query(models.TripMember).filter(
            models.TripMember.linked_user_id.isnot(None)
        ).all()
        for m in trip_members:
            canonical = canonical_map.get(m.linked_user_id)
            if canonical and m.person_id != canonical.id:
                m.person_id = canonical.id

        # Step 4 — remove non-PayTrack trip members
        db.query(models.TripMember).filter(
            models.TripMember.linked_user_id.is_(None)
        ).delete(synchronize_session=False)

        db.commit()
        print("[reconcile] Canonical persons reconciled OK.")
    except Exception as exc:
        db.rollback()
        print(f"[reconcile] WARNING: reconciliation failed — {exc}")
    finally:
        db.close()


_reconcile_canonical_persons()

app = FastAPI(title="Payment Assistant API", version="1.0.0")

_raw_origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://localhost:5173,http://127.0.0.1:5173")
origins = [o.strip() for o in _raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR = os.path.join(os.path.dirname(__file__), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")

app.include_router(auth_router)
app.include_router(payments.router)
app.include_router(people.router)
app.include_router(payment_methods.router)
app.include_router(categories.router)
app.include_router(analytics.router)
app.include_router(trips.router)
app.include_router(users.router)
app.include_router(settlements.router)


@app.get("/")
def root():
    return {"status": "ok", "message": "Payment Assistant API"}


@app.on_event("startup")
def seed_defaults():
    """Seed default categories on first run."""
    from database import SessionLocal
    db = SessionLocal()
    try:
        if db.query(models.Category).count() == 0:
            defaults = [
                {"name": "Food & Dining", "icon": "🍔", "color": "#f59e0b", "is_default": True},
                {"name": "Transportation", "icon": "🚗", "color": "#3b82f6", "is_default": True},
                {"name": "Shopping", "icon": "🛍️", "color": "#ec4899", "is_default": True},
                {"name": "Entertainment", "icon": "🎬", "color": "#8b5cf6", "is_default": True},
                {"name": "Utilities", "icon": "⚡", "color": "#10b981", "is_default": True},
                {"name": "Healthcare", "icon": "🏥", "color": "#ef4444", "is_default": True},
                {"name": "Travel", "icon": "✈️", "color": "#06b6d4", "is_default": True},
                {"name": "Groceries", "icon": "🛒", "color": "#84cc16", "is_default": True},
                {"name": "Rent & Bills", "icon": "🏠", "color": "#f97316", "is_default": True},
                {"name": "Education", "icon": "📚", "color": "#6366f1", "is_default": True},
                {"name": "Subscriptions", "icon": "📱", "color": "#14b8a6", "is_default": True},
                {"name": "Other", "icon": "💰", "color": "#6b7280", "is_default": True},
            ]
            for d in defaults:
                db.add(models.Category(**d))
            db.commit()
    finally:
        db.close()
