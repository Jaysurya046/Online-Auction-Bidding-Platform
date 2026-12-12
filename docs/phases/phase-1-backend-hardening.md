# Phase 1: Backend Environment Hardening, PostgreSQL Configuration & RBAC

## 1. What It Is
Phase 1 hardens the Django authority service (`backend/`) so configuration secrets, CORS policies, database persistence, API throttling, and role-based access control (RBAC) meet production standards rather than local development defaults.

## 2. What Was Done
- **Environment-Driven Settings (`backend/auction_core/settings.py`, `backend/.env.example`)**:
  - Replaced hardcoded `SECRET_KEY`, `DEBUG = True`, `ALLOWED_HOSTS = ['*']`, and `CORS_ALLOW_ALL_ORIGINS = True` with `django-environ` variables.
  - Configured `DATABASES` to load PostgreSQL via `DATABASE_URL` (`CONN_MAX_AGE = 60` for persistent pooling) with an automatic SQLite fallback for local development.
  - Added DRF pagination (`PageNumberPagination`, `PAGE_SIZE = 20`), rate throttling (`AnonRateThrottle` / `UserRateThrottle`), `JWT_SIGNING_KEY` sharing, `REDIS_URL`, and HTTPS security headers when `DJANGO_DEBUG=False`.
- **RBAC & Privilege Escalation Prevention (`backend/accounts/permissions.py`, `backend/accounts/serializers.py`, `backend/accounts/views.py`)**:
  - Blocked public self-registration from assigning `role='admin'` inside `UserSerializer.validate_role`.
  - Locked `role` as read-only in `ProfileSerializer`.
  - Added `CustomTokenObtainPairSerializer` so JWT access tokens embed `username` and `role` claims for stateless verification by downstream services.
  - Enforced `IsSellerOrAdmin`, `IsAuctionOwnerOrAdmin`, and `IsTransactionParticipantOrAdmin` across `AuctionViewSet` and `TransactionViewSet` in `backend/auctions/views.py`.
- **Schema Indexes & Healthchecks (`backend/auctions/models.py`, `backend/auctions/migrations/0002_...py`, `backend/auctions/urls.py`)**:
  - Added `min_bid_increment` and composite database indexes on `Auction(status, end_time)`, `Auction(seller, status)`, `Bid(auction, -amount)`, and `Bid(auction, -timestamp)`.
  - Added `HealthCheckView` at `/api/auctions/health/` checking live database and Redis connectivity.

## 3. Technologies Used
- **Django 6.0 & Django REST Framework** — Core API authority, ORM, and viewset permissions.
- **django-environ** — Typed `.env` configuration and `DATABASE_URL` parsing.
- **djangorestframework-simplejwt (HS256)** — Stateless JWT issuance with custom role claims.
- **PostgreSQL 15 (`psycopg2-binary`)** — ACID-compliant relational storage with row-level locking and composite B-tree indexes.
- **django-cors-headers** — Origin allowlist enforcement.

## 4. Architecture Diagram

```mermaid
flowchart LR
    Client["Client (Next.js / React Admin)"] -->|"HTTPS + Bearer JWT"| DRF["Django REST API"]
    DRF -->|"Verify HS256 + Role Claims"| RBAC["RBAC Permissions (IsSellerOrAdmin / Owner)"]
    RBAC -->|"Read/Write via env.db()"| PG[("PostgreSQL 15")]
    DRF -->|"Sync Auction Meta & Hot Price"| Redis[("Redis 7")]
    Health["GET /api/auctions/health/"] --> PG
    Health --> Redis
```
