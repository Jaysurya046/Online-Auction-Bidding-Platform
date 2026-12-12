# Phase 3: Resilient Async Worker & Atomic Auction Settlement

## 1. What It Is
Phase 3 guarantees reliable, crash-safe asynchronous persistence from Redis into the relational database and automates deterministic winner selection and transaction creation when auctions expire.

## 2. What Was Done
- **Reliable Queue Consumer with Dead-Letter Queue (`backend/auctions/management/commands/process_bids.py`)**:
  - Switched from hardcoded `localhost:6379` to `get_redis_client()` configured via `settings.REDIS_URL`.
  - Replaced simple `BLPOP` with reliable `BRPOPLPUSH` (`bid_queue` -> `bid_queue:processing`), acknowledging (`LREM`) only after persistence completes.
  - Added graceful `SIGINT`/`SIGTERM` signal handling, a `--once` drain mode, and Dead-Letter Queue (`bid_dead_letter_queue`) routing for malformed payloads or unexpected persistence errors.
- **Double-Gate Transactional Persistence & Settlement (`backend/auctions/services.py`)**:
  - Extracted `process_queued_bid()` using `Decimal` arithmetic and `Auction.objects.select_for_update()` row locking to re-verify auction status, `end_time`, seller restriction, and `min_bid_increment`.
  - Implemented `close_auction(auction_id)` to atomically close an auction, pick the winning `Bid` ordered by `(-amount, timestamp)`, create an idempotent `Transaction`, and sync the closed status back to Redis.
- **Automated Expiration Watcher (`backend/auctions/management/commands/close_expired_auctions.py`, `backend/seed_data.py`)**:
  - Added the `close_expired_auctions` management command (one-shot or `--watch --interval 10`) to settle expired active auctions automatically.
  - Updated `seed_data.py` to pre-warm Redis via `sync_auction_to_redis`.

## 3. Technologies Used
- **Django Management Commands & `transaction.atomic()`** — Pessimistic row-level locking (`SELECT ... FOR UPDATE`) for strict winner consistency.
- **Python `Decimal`** — Exact financial currency comparisons without floating-point drift.
- **Redis Reliable Lists (`BRPOPLPUSH`, `LREM`, DLQ)** — Zero-message-loss asynchronous persistence pipeline.

## 4. Architecture Diagram

```mermaid
flowchart TD
    Q["Redis: bid_queue"] -->|"BRPOPLPUSH"| Proc["Redis: bid_queue:processing"]
    Proc -->|"Consume"| Worker["Django Worker: process_bids"]
    Worker -->|"transaction.atomic + select_for_update"| DB[("PostgreSQL: Auction & Bid")]
    Worker -->|"On Success / Business Reject: LREM"| Ack["Acknowledge & Remove"]
    Worker -->|"On Parse / System Error"| DLQ["Redis: bid_dead_letter_queue"]
    Timer["Settlement Worker: close_expired_auctions"] -->|"end_time <= now"| Close["close_auction() + Transaction"]
    Close --> DB
    Close -->|"sync_auction_to_redis (status=closed)"| RedisMeta["Redis: auction:id:meta"]
```
