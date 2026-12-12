# Online Auction & Bidding Platform

A scalable, backend-centric online auction platform built for high-concurrency real-time bidding with strict data consistency guarantees. It pairs a **Django REST + Gunicorn** core authority with a **Node.js + Socket.io** real-time bidding engine, **Redis** atomic Lua validation and queuing, **PostgreSQL** row-locked persistence, and **Next.js / React** frontends.

---

## Current Project Status

All four **Production Hardening Phases** are implemented, unit-tested, and documented with architecture diagrams:

| Phase | Scope | Documentation |
| :--- | :--- | :--- |
| **Phase 1** | Environment config (`django-environ`), PostgreSQL `DATABASE_URL` pooling, JWT role claims, RBAC permissions, DB indexes, and `/api/auctions/health/` | [phase-1-backend-hardening.md](docs/phases/phase-1-backend-hardening.md) |
| **Phase 2** | Stateless Socket.io JWT handshake auth, atomic Redis Lua bid script (`ATOMIC_BID_LUA`) with integer-cent validation, `@socket.io/redis-adapter`, and `/health` | [phase-2-realtime-security-atomicity.md](docs/phases/phase-2-realtime-security-atomicity.md) |
| **Phase 3** | Reliable `BRPOPLPUSH` bid worker with Dead-Letter Queue (`bid_dead_letter_queue`), `Decimal` double-gate validation, and atomic auction settlement (`close_expired_auctions`) | [phase-3-resilient-worker-settlement.md](docs/phases/phase-3-resilient-worker-settlement.md) |
| **Phase 4** | Hardened non-root Dockerfiles, Gunicorn WSGI, health-checked `docker-compose.yml` (`db`, `redis`, `backend`, `bid-worker`, `settlement-worker`, `realtime`), and WebSocket load testing | [phase-4-orchestration-load-testing.md](docs/phases/phase-4-orchestration-load-testing.md) |

---

## System Architecture

```mermaid
flowchart TB
    subgraph Clients["Frontend & Load Testing"]
        Next["Next.js Marketplace (:3000)"]
        React["React Seller/Admin Dashboard (:3001)"]
        Load["loadtest/concurrent_bids.js"]
    end

    subgraph Services["Backend & Real-Time Services"]
        Django["Django REST + Gunicorn (:8000)"]
        Realtime["Node.js Socket.io + Redis Adapter (:4000)"]
        BidW["Django Worker: process_bids"]
        SettleW["Django Worker: close_expired_auctions"]
    end

    subgraph Data["State & Queues"]
        PG[("PostgreSQL 15")]
        Redis[("Redis 7 AOF (Lua + Pub/Sub + Queues)")]
    end

    Next -->|"REST + Bearer JWT"| Django
    React -->|"REST + Bearer JWT"| Django
    Next -->|"WebSocket + JWT"| Realtime
    Load -->|"N Concurrent WebSockets + JWT"| Realtime

    Django -->|"ACID / select_for_update()"| PG
    Django -->|"Sync Active Meta & Price"| Redis
    Realtime -->|"EVAL placeAtomicBid + LPUSH"| Redis
    BidW -->|"BRPOPLPUSH / DLQ"| Redis
    BidW -->|"Row-Locked Bid Persist"| PG
    SettleW -->|"Close & Create Transaction"| PG
    SettleW -->|"Update Status in Redis"| Redis
```

---

## Concurrency Control & Consistency

1. **Gate 1 — Atomic Redis Lua Script (`realtime/bidEngine.js`)**:
   - Socket.io connections verify the Django `HS256` JWT before accepting events; bidder identity is taken strictly from `socket.user`.
   - `placeAtomicBid` executes inside a single Redis Lua call: parses amounts as integer cents, verifies `status == "active"` and `nowMs <= end_time_ms`, blocks seller self-bidding, validates `currentPrice + min_increment`, updates the hot price, and pushes the payload onto `bid_queue`.
2. **Gate 2 — Transactional Persistence & DLQ (`backend/auctions/services.py`, `process_bids.py`)**:
   - The `process_bids` worker consumes `bid_queue` via reliable `BRPOPLPUSH` -> `bid_queue:processing` and acknowledges with `LREM`.
   - `process_queued_bid()` validates `Decimal` amounts inside `transaction.atomic()` with `Auction.objects.select_for_update()`. Failed/malformed payloads are routed to `bid_dead_letter_queue`.
3. **Atomic Settlement (`close_expired_auctions.py`)**:
   - Expired auctions are closed under `select_for_update()` via `close_auction()`, deterministically selecting the highest `(amount, -timestamp)` bid, recording an idempotent `Transaction`, and syncing `status='closed'` to Redis.

---

## Project Structure

```text
.
├── backend/                  # Django REST API, RBAC, models, migrations, & workers
├── realtime/                 # Node.js Socket.io + JWT + Redis Lua bidding engine
├── frontend-marketplace/     # Next.js buyer marketplace
├── frontend-admin/           # React seller & administrator dashboard
├── loadtest/                 # Concurrent WebSocket load-test harness
├── docs/phases/              # Phase 1–4 technical docs & Mermaid diagrams
├── docker-compose.yml        # Full production-style container orchestration
└── .env.example              # Root environment template for Docker Compose
```

---

## Key API & Health Endpoints

- **Auth**: `POST /api/accounts/register/`, `POST /api/accounts/login/`, `POST /api/accounts/token/refresh/`, `GET/PATCH /api/accounts/profile/`
- **Auctions & Settlement**: `/api/auctions/listings/`, `POST /api/auctions/listings/<id>/close/`, `/api/auctions/bids/`, `/api/auctions/transactions/`
- **Healthchecks**:
  - Django (DB + Redis): `GET /api/auctions/health/`
  - Real-time Engine (Redis): `GET http://localhost:4000/health`

---

## Setup Instructions

### Option A: Docker Compose (Recommended)

1. Copy `.env.example` to `.env` and set strong `POSTGRES_PASSWORD`, `DJANGO_SECRET_KEY`, and matching `JWT_SIGNING_KEY` values:
   ```bash
   cp .env.example .env
   ```
2. Build and start PostgreSQL, Redis, Django (Gunicorn), `bid-worker`, `settlement-worker`, and the Node.js real-time service:
   ```bash
   docker compose up --build
   ```

### Option B: Local Development

#### Prerequisites
- Python 3.11+
- Node.js 20+
- Redis 7 running on `localhost:6379` (and PostgreSQL 15 if setting `DATABASE_URL`; defaults to SQLite locally)

#### 1. Backend & Workers (`backend/`)
Copy `backend/.env.example` to `backend/.env` if customizing variables, then run:
```bash
cd backend
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
python manage.py migrate
python seed_data.py
python manage.py runserver
```
Run the async bid persistence and settlement workers in separate terminals:
```bash
python manage.py process_bids
python manage.py close_expired_auctions --watch --interval 10
```

#### 2. Real-time Service (`realtime/`)
Copy `realtime/.env.example` to `realtime/.env` (ensure `JWT_SIGNING_KEY` matches Django), then run:
```bash
cd realtime
npm install
npm start
```

#### 3. Frontends
```bash
# Next.js Marketplace (port 3000)
cd frontend-marketplace && npm install && npm run dev

# React Seller/Admin Dashboard (port 3001)
cd frontend-admin && npm install && npm run dev
```

---

## Testing & Load Benchmarking

### Unit Tests
- **Django** (`7` tests covering registration role lock, JWT claims, RBAC, atomic `process_queued_bid`, `close_auction`, `close_expired_auctions`, and DLQ routing):
  ```bash
  cd backend
  .\venv\Scripts\python.exe manage.py test accounts auctions --verbosity=2
  ```
- **Real-time Engine** (`parseCents`, `verifySocketJwt`, and Lua script structural checks):
  ```bash
  cd realtime
  npm test
  ```

### Concurrent Bidding Load Test (`loadtest/`)
With Redis and the `realtime` service running, simulate 50 simultaneous authenticated bidders targeting an active auction:
```bash
cd loadtest
npm install
npm run loadtest
```
Customize via environment variables: `REALTIME_URL`, `JWT_SIGNING_KEY`, `AUCTION_ID`, `CONCURRENCY`, and `BASE_BID`.
