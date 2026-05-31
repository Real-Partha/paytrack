# PayTrack — Payment Assistant

A full-featured, beautifully designed local payment tracking app with split bills, analytics, and bill image storage.

## Features

- **Payment Tracking** — Log payments with amount, category, merchant, payment method, date, and notes
- **Split Payments** — Split any payment among multiple people with equal or custom amounts; track who has paid back
- **Bill Images** — Upload and view bill photos attached to any payment
- **People Management** — Add people with contact info and colorful avatars; view what each person owes you
- **Payment Methods** — Manage UPI IDs, debit/credit cards, cash, and net banking accounts
- **Categories** — Colorful, icon-based categories with spending breakdowns
- **Analytics Dashboard** — Spending trends, category pie charts, monthly comparisons, method breakdowns
- **Fully Responsive** — Works on desktop and mobile

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Python 3.10+ · FastAPI · SQLAlchemy · SQLite |
| Frontend | Next.js 14 · React 18 · Tailwind CSS |
| Charts | Recharts |
| Animations | Framer Motion |
| Forms | React Hook Form + Zod |

## Quick Start (Windows)

### One-time setup
```powershell
.\setup.ps1
```

### Start the app
```powershell
.\start.ps1
```

Then open **http://localhost:3000** in your browser.

## Manual Start

### Backend
```powershell
cd backend
python -m venv venv
.\venv\Scripts\pip install -r requirements.txt
.\venv\Scripts\uvicorn main:app --reload --port 8000
```

### Frontend (new terminal)
```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:3000

## Project Structure

```
Payment Assistant/
├── backend/
│   ├── main.py              # FastAPI app + startup seed
│   ├── database.py          # SQLite + SQLAlchemy setup
│   ├── models.py            # Database models
│   ├── schemas.py           # Pydantic schemas
│   ├── routers/
│   │   ├── payments.py      # Payment CRUD + image upload
│   │   ├── people.py        # People CRUD + splits
│   │   ├── payment_methods.py
│   │   ├── categories.py
│   │   └── analytics.py     # All analytics endpoints
│   └── uploads/             # Bill images stored here
│
└── frontend/
    ├── app/
    │   ├── page.tsx          # Dashboard
    │   ├── payments/         # Payment list, new, detail, edit
    │   ├── people/           # People list + owe detail
    │   ├── payment-methods/  # Methods management
    │   ├── analytics/        # Full analytics page
    │   └── categories/       # Category management
    ├── components/
    │   ├── layout/           # Sidebar, MobileNav
    │   ├── ui/               # Button, Input, Modal, Badge, Avatar...
    │   ├── dashboard/        # StatCard
    │   ├── payments/         # SplitCalculator
    │   └── charts/           # Area, Bar, Donut charts
    └── lib/
        ├── api.ts            # All API calls
        ├── types.ts          # TypeScript types
        └── utils.ts          # Formatting helpers
```

## API Reference

| Method | Endpoint | Description |
|---|---|---|
| GET/POST | `/api/payments` | List/create payments |
| GET/PUT/DELETE | `/api/payments/{id}` | Get/update/delete payment |
| POST | `/api/payments/{id}/image` | Upload bill image |
| PATCH | `/api/payments/{id}/splits/{split_id}` | Settle/unsettle a split |
| GET/POST | `/api/people` | List/create people |
| GET/PUT/DELETE | `/api/people/{id}` | Manage a person |
| GET | `/api/people/{id}/splits` | Get splits for a person |
| GET/POST | `/api/payment-methods` | List/create payment methods |
| GET/POST | `/api/categories` | List/create categories |
| GET | `/api/analytics/overview` | Overview stats |
| GET | `/api/analytics/spending-by-category` | Category breakdown |
| GET | `/api/analytics/spending-over-time` | Time series |
| GET | `/api/analytics/payment-methods` | Method breakdown |
| GET | `/api/analytics/monthly-comparison` | Monthly chart data |
| GET | `/api/analytics/people-owed` | Who owes what |

API docs available at: **http://localhost:8000/docs**
