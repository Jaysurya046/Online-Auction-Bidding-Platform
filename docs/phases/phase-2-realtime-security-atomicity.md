# Phase 2: Real-Time Engine Security & Atomic Redis Lua Bidding

## 1. What It Is
Phase 2 secures the Node.js Socket.io bidding service (`realtime/`) against identity spoofing and eliminates lock-expiry race conditions during concurrent "last-second" bidding wars.

## 2. What Was Done
- **Stateless JWT Socket Authentication (`realtime/bidEngine.js`, `realtime/index.js`)**:
  - Added an `io.use(...)` handshake middleware calling `verifySocketJwt` with `JWT_SIGNING_KEY` (`HS256`).
  - Attached the verified `socket.user` (`id`, `username`, `role`) onto the socket session so `place_bid` never trusts a client-supplied `userId`.
- **Atomic Redis Lua Bid Execution (`realtime/bidEngine.js`)**:
  - Replaced the previous `SET NX EX` + `DEL` lock pattern with a single atomic Lua script (`ATOMIC_BID_LUA`, registered as `redis.placeAtomicBid`).
  - Inside one single-threaded Redis execution step, the script parses amounts into integer cents (`toCents`), verifies `status == "active"`, rejects expired bids (`nowMs > end_time_ms`), blocks self-bidding by the seller, enforces `min_increment`, updates `auction:<id>:price`, sets `has_bids`, and `LPUSH`es the validated bid payload onto `bid_queue`.
- **Horizontal Scaling & Operational Hardening (`realtime/index.js`, `realtime/.env.example`, `realtime/test.js`)**:
  - Configured `@socket.io/redis-adapter` with dedicated `pubClient` and `subClient` connections so multiple Node.js replicas broadcast `bid_update` events to all rooms.
  - Restricted CORS via `CORS_ORIGIN`, added `GET /health`, and added unit tests in `realtime/test.js` (`npm test`).

## 3. Technologies Used
- **Node.js 20 & Express 5** — High-concurrency event loop and `/health` endpoint.
- **Socket.io 4 + `@socket.io/redis-adapter`** — WebSocket room broadcasting across scaled Node.js instances.
- **Redis 7 + Lua Scripting (`ioredis`)** — Single-threaded atomic validation, integer-cent math, and queue ingestion.
- **jsonwebtoken** — HS256 JWT verification synchronized with Django SimpleJWT.

## 4. Architecture Diagram

```mermaid
sequenceDiagram
    participant Bidder as Bidder Client
    participant Node as Node.js Socket.io
    participant Redis as Redis (Lua + Pub/Sub)

    Bidder->>Node: Connect with auth.token (JWT)
    Node->>Node: verifySocketJwt(token, JWT_SIGNING_KEY)
    Bidder->>Node: emit("place_bid", { auctionId, amount })
    Node->>Node: parseCents(amount)
    Node->>Redis: EVAL placeAtomicBid (priceKey, metaKey, bid_queue)
    alt Valid & Higher Bid Before end_time_ms
        Redis-->>Node: {1, newPrice} (SET price + LPUSH bid_queue)
        Node->>Redis: Publish bid_update via Redis Adapter
        Redis-->>Node: Broadcast to auction room replicas
        Node-->>Bidder: emit("bid_update", { newPrice, bidderId })
    else Expired / Too Low / Self-Bid
        Redis-->>Node: {0, ERROR_CODE}
        Node-->>Bidder: emit("bid_error", { message })
    end
```
