# Phase 4: Production Container Orchestration, Gunicorn & Load Testing

## 1. What It Is
Phase 4 packages the entire backend, real-time engine, background workers, and backing data stores into a health-checked, persistent Docker Compose stack and provides an automated concurrent bidding load test harness.

## 2. What Was Done
- **Production WSGI & Hardened Dockerfiles (`backend/Dockerfile`, `backend/requirements.txt`, `realtime/Dockerfile`)**:
  - Added `gunicorn` to `backend/requirements.txt` and configured `backend/Dockerfile` to run migrations followed by multi-worker Gunicorn (`--workers 4 --threads 2 --timeout 30`) as a non-root `appuser`.
  - Hardened `realtime/Dockerfile` with `npm ci --omit=dev` and non-root `node` user execution.
- **Full Multi-Service Orchestration (`docker-compose.yml`, `.env.example`)**:
  - Added persistent named volumes (`postgres_data`, `redis_data` with Redis AOF enabled via `--appendonly yes`).
  - Added container healthchecks for `db` (`pg_isready`), `redis` (`redis-cli ping`), `backend` (`/api/auctions/health/`), and `realtime` (`/health`), enforcing `condition: service_healthy` startup ordering.
  - Added dedicated `bid-worker` (`process_bids`) and `settlement-worker` (`close_expired_auctions --watch --interval 10`) containers with `restart: unless-stopped`.
- **Concurrent Load Testing Harness (`loadtest/concurrent_bids.js`, `loadtest/package.json`)**:
  - Built an authenticated WebSocket load generator using `socket.io-client` and `jsonwebtoken` that opens `N` simultaneous bidder connections (`CONCURRENCY=50` default), joins an auction room, fires concurrent bids simultaneously, and reports accepted/rejected counts plus `p95LatencyMs`.

## 3. Technologies Used
- **Docker & Docker Compose** — Isolated multi-container orchestration, healthchecks, and persistent volumes.
- **Gunicorn** — Production-grade pre-fork WSGI HTTP server for Django.
- **Redis AOF + PostgreSQL Volumes** — Durable state recovery across container restarts.
- **Socket.io Client + Node.js `performance.now()`** — Concurrent "last-second" bidding war simulation and p95 latency measurement.

## 4. Architecture Diagram

```mermaid
flowchart TB
    subgraph Clients["External Clients & Load Test"]
        Next["Next.js Marketplace :3000"]
        React["React Admin :3001"]
        Load["loadtest/concurrent_bids.js"]
    end

    subgraph Compose["Docker Compose Production Stack"]
        Backend["backend (Gunicorn :8000)"]
        Realtime["realtime (Node.js Socket.io :4000)"]
        BidW["bid-worker (process_bids)"]
        SettleW["settlement-worker (close_expired_auctions)"]
        PG[("db: PostgreSQL 15 + postgres_data")]
        Redis[("redis: Redis 7 AOF + redis_data")]
    end

    Next -->|"REST"| Backend
    React -->|"REST"| Backend
    Next -->|"WebSocket + JWT"| Realtime
    Load -->|"N Concurrent WebSockets + JWT"| Realtime

    Backend --> PG
    Backend --> Redis
    Realtime -->|"Atomic Lua + Pub/Sub"| Redis
    BidW -->|"BRPOPLPUSH"| Redis
    BidW --> PG
    SettleW --> PG
    SettleW --> Redis
```
