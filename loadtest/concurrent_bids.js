const jwt = require('jsonwebtoken');
const { io } = require('socket.io-client');

const REALTIME_URL = process.env.REALTIME_URL || 'http://localhost:4000';
const JWT_SIGNING_KEY =
  process.env.JWT_SIGNING_KEY ||
  'django-insecure-%14qwh6(d6)u%u5lpd+$!by#&hyziv33g0&@0-r#znz2(u&rsn';
const AUCTION_ID = Number(process.env.AUCTION_ID || 1);
const CONCURRENCY = Number(process.env.CONCURRENCY || 50);
const BASE_BID = Number(process.env.BASE_BID || 2000);

function makeToken(userId) {
  return jwt.sign(
    { user_id: userId, username: `load_bidder_${userId}`, role: 'buyer' },
    JWT_SIGNING_KEY,
    { algorithm: 'HS256', expiresIn: '10m' }
  );
}

async function runLoadTest() {
  console.log(`Connecting ${CONCURRENCY} concurrent bidders to ${REALTIME_URL} for auction #${AUCTION_ID}...`);

  const clients = [];
  const latencies = [];
  let accepted = 0;
  let rejected = 0;

  await Promise.all(
    Array.from({ length: CONCURRENCY }, (_, idx) => {
      const userId = 1000 + idx;
      return new Promise((resolve, reject) => {
        const socket = io(REALTIME_URL, {
          auth: { token: makeToken(userId) },
          transports: ['websocket'],
        });
        socket.on('connect', () => {
          socket.emit('join_auction', AUCTION_ID);
          clients.push({ socket, idx, userId });
          resolve();
        });
        socket.on('connect_error', (err) => reject(err));
      });
    })
  );

  // Fire all bids simultaneously to simulate a last-second bidding war
  await Promise.all(
    clients.map(({ socket, idx }) => {
      return new Promise((resolve) => {
        const startedAt = performance.now();
        const bidAmount = (BASE_BID + idx * 5).toFixed(2);

        const onUpdate = (payload) => {
          if (Number(payload.bidderId) === 1000 + idx) {
            latencies.push(performance.now() - startedAt);
            accepted += 1;
            cleanup();
            resolve();
          }
        };

        const onError = () => {
          latencies.push(performance.now() - startedAt);
          rejected += 1;
          cleanup();
          resolve();
        };

        const timer = setTimeout(() => {
          cleanup();
          resolve();
        }, 5000);

        function cleanup() {
          clearTimeout(timer);
          socket.off('bid_update', onUpdate);
          socket.off('bid_error', onError);
        }

        socket.on('bid_update', onUpdate);
        socket.on('bid_error', onError);
        socket.emit('place_bid', { auctionId: AUCTION_ID, amount: bidAmount });
      });
    })
  );

  clients.forEach(({ socket }) => socket.disconnect());

  latencies.sort((a, b) => a - b);
  const p95 = latencies[Math.floor(latencies.length * 0.95)] || 0;
  console.log({
    concurrency: CONCURRENCY,
    accepted,
    rejected,
    p95LatencyMs: Number(p95.toFixed(2)),
  });
}

runLoadTest().catch((err) => {
  console.error('Load test failed:', err.message);
  process.exit(1);
});
