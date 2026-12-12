const assert = require('assert');
const jwt = require('jsonwebtoken');
const { ATOMIC_BID_LUA, parseCents, verifySocketJwt } = require('./bidEngine');

function runTests() {
  // 1. Decimal cents parsing
  assert.deepStrictEqual(parseCents('1250.5'), { cents: 125050, formatted: '1250.50' });
  assert.deepStrictEqual(parseCents(500), { cents: 50000, formatted: '500.00' });
  assert.throws(() => parseCents('-10'), /positive number/);
  assert.throws(() => parseCents('10.123'), /up to 2 decimal places/);
  assert.throws(() => parseCents('0'), /greater than zero/);

  // 2. JWT verification
  const secret = 'test-shared-jwt-secret';
  const validToken = jwt.sign({ user_id: 42, username: 'alice', role: 'buyer' }, secret, { algorithm: 'HS256' });
  const decoded = verifySocketJwt(`Bearer ${validToken}`, secret);
  assert.deepStrictEqual(decoded, { id: '42', username: 'alice', role: 'buyer' });

  assert.throws(() => verifySocketJwt('', secret), /required/);
  assert.throws(() => verifySocketJwt(validToken, 'wrong-secret'), /invalid signature/);

  // 3. Lua script structural checks
  assert(ATOMIC_BID_LUA.includes('LPUSH'), 'Lua script must push accepted bids atomically');
  assert(ATOMIC_BID_LUA.includes('AUCTION_ENDED'), 'Lua script must enforce auction end_time_ms');

  console.log('All realtime bidEngine unit tests passed.');
}

runTests();
