const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { createAdapter } = require('@socket.io/redis-adapter');
const Redis = require('ioredis');
const cors = require('cors');
require('dotenv').config();

const { ATOMIC_BID_LUA, parseCents, verifySocketJwt } = require('./bidEngine');

const PORT = Number(process.env.PORT || 4000);
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379/0';
const JWT_SIGNING_KEY =
  process.env.JWT_SIGNING_KEY ||
  process.env.DJANGO_SECRET_KEY ||
  'django-insecure-%14qwh6(d6)u%u5lpd+$!by#&hyziv33g0&@0-r#znz2(u&rsn';

const ALLOWED_ORIGINS = (process.env.CORS_ORIGIN || 'http://localhost:3000,http://localhost:3001')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const app = express();
app.use(cors({ origin: ALLOWED_ORIGINS, credentials: true }));

const redis = new Redis(REDIS_URL, { maxRetriesPerRequest: 3 });
redis.defineCommand('placeAtomicBid', {
  numberOfKeys: 3,
  lua: ATOMIC_BID_LUA,
});

app.get('/health', async (_req, res) => {
  try {
    const pong = await redis.ping();
    res.status(200).json({ status: 'healthy', redis: pong });
  } catch (err) {
    res.status(503).json({ status: 'degraded', error: err.message });
  }
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: ALLOWED_ORIGINS,
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

if (process.env.ENABLE_REDIS_ADAPTER !== 'false') {
  const pubClient = redis.duplicate();
  const subClient = redis.duplicate();
  pubClient.on('error', (err) => console.error('Redis pubClient error:', err.message));
  subClient.on('error', (err) => console.error('Redis subClient error:', err.message));
  io.adapter(createAdapter(pubClient, subClient));
}

io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization;
    socket.user = verifySocketJwt(token, JWT_SIGNING_KEY);
    next();
  } catch (err) {
    next(new Error(`Unauthorized: ${err.message}`));
  }
});

async function placeBid(auctionId, user, rawAmount) {
  const cleanAuctionId = Number(auctionId);
  if (!Number.isInteger(cleanAuctionId) || cleanAuctionId <= 0) {
    throw new Error('Invalid auctionId');
  }

  const { cents, formatted } = parseCents(rawAmount);
  const nowMs = Date.now();
  const payload = JSON.stringify({
    auctionId: cleanAuctionId,
    userId: user.id,
    username: user.username,
    amount: formatted,
    timestamp: new Date(nowMs).toISOString(),
  });

  const [accepted, detail] = await redis.placeAtomicBid(
    `auction:${cleanAuctionId}:price`,
    `auction:${cleanAuctionId}:meta`,
    'bid_queue',
    cents,
    formatted,
    nowMs,
    user.id,
    payload
  );

  if (accepted !== 1) {
    const messages = {
      INVALID_AMOUNT: 'Invalid bid amount',
      AUCTION_NOT_ACTIVE: 'Auction is not active',
      AUCTION_ENDED: 'Auction has already ended',
      SELLER_CANNOT_BID: 'Sellers cannot bid on their own auctions',
      BID_TOO_LOW: 'Bid must exceed current price and minimum increment',
    };
    throw new Error(messages[detail] || detail || 'Bid rejected');
  }

  return { success: true, newPrice: formatted };
}

io.on('connection', (socket) => {
  console.log(`Authenticated client connected: ${socket.id} (user=${socket.user.id})`);

  socket.on('join_auction', (auctionId) => {
    const cleanId = Number(auctionId);
    if (!Number.isInteger(cleanId) || cleanId <= 0) {
      socket.emit('bid_error', { message: 'Invalid auctionId' });
      return;
    }
    socket.join(`auction_${cleanId}`);
  });

  socket.on('place_bid', async (data) => {
    try {
      const { auctionId, amount } = data || {};
      const result = await placeBid(auctionId, socket.user, amount);
      io.to(`auction_${Number(auctionId)}`).emit('bid_update', {
        auctionId: Number(auctionId),
        newPrice: result.newPrice,
        bidderId: socket.user.id,
        bidderUsername: socket.user.username,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      socket.emit('bid_error', { message: error.message });
    }
  });

  socket.on('disconnect', () => {
    console.log(`Client disconnected: ${socket.id}`);
  });
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Real-time bidding service running on port ${PORT}`);
  });
}

module.exports = { app, server, io, placeBid };
