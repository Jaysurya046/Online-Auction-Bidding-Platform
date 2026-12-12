const jwt = require('jsonwebtoken');

/**
 * Atomic Redis Lua script for auction bid validation and queueing.
 *
 * KEYS[1] = auction:<id>:price
 * KEYS[2] = auction:<id>:meta
 * KEYS[3] = bid_queue
 *
 * ARGV[1] = bid amount in integer cents
 * ARGV[2] = formatted decimal bid string (e.g. "1250.50")
 * ARGV[3] = current server UTC epoch milliseconds
 * ARGV[4] = authenticated bidder userId
 * ARGV[5] = JSON payload to LPUSH onto bid_queue
 */
const ATOMIC_BID_LUA = `
local priceKey = KEYS[1]
local metaKey = KEYS[2]
local queueKey = KEYS[3]

local bidCents = tonumber(ARGV[1])
local bidStr = ARGV[2]
local nowMs = tonumber(ARGV[3])
local userId = tostring(ARGV[4])
local payload = ARGV[5]

if not bidCents or bidCents <= 0 then
  return {0, "INVALID_AMOUNT"}
end

local function toCents(val)
  if not val then return nil end
  local s = tostring(val)
  local whole, frac = string.match(s, "^(%d+)%.?(%d*)$")
  if not whole then return nil end
  frac = string.sub(frac .. "00", 1, 2)
  return tonumber(whole) * 100 + tonumber(frac)
end

local status = redis.call("HGET", metaKey, "status")
if status and status ~= "active" then
  return {0, "AUCTION_NOT_ACTIVE"}
end

local endTimeMs = tonumber(redis.call("HGET", metaKey, "end_time_ms") or "0")
if endTimeMs > 0 and nowMs > endTimeMs then
  return {0, "AUCTION_ENDED"}
end

local sellerId = redis.call("HGET", metaKey, "seller_id")
if sellerId and tostring(sellerId) == userId then
  return {0, "SELLER_CANNOT_BID"}
end

local currentRaw = redis.call("GET", priceKey)
local currentCents = toCents(currentRaw)
local minIncCents = toCents(redis.call("HGET", metaKey, "min_increment")) or 100
local hasBids = redis.call("HGET", metaKey, "has_bids")

if currentCents then
  if hasBids == "1" then
    if bidCents < (currentCents + minIncCents) then
      return {0, "BID_TOO_LOW"}
    end
  else
    if bidCents < currentCents and bidCents <= currentCents then
      return {0, "BID_TOO_LOW"}
    end
    if bidCents <= currentCents then
      return {0, "BID_TOO_LOW"}
    end
  end
end

redis.call("SET", priceKey, bidStr)
redis.call("HSET", metaKey, "has_bids", "1")
redis.call("LPUSH", queueKey, payload)

return {1, bidStr}
`;

function parseCents(rawAmount) {
  if (rawAmount === null || rawAmount === undefined) {
    throw new Error('Bid amount is required');
  }
  const str = String(rawAmount).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(str)) {
    throw new Error('Bid amount must be a positive number with up to 2 decimal places');
  }
  const [whole, frac = ''] = str.split('.');
  const cents = Number(whole) * 100 + Number((frac + '00').slice(0, 2));
  if (!Number.isSafeInteger(cents) || cents <= 0) {
    throw new Error('Bid amount must be greater than zero');
  }
  return {
    cents,
    formatted: `${whole}.${(frac + '00').slice(0, 2)}`,
  };
}

function verifySocketJwt(token, secret) {
  if (!token) {
    throw new Error('Authentication token is required');
  }
  const cleanToken = token.startsWith('Bearer ') ? token.slice(7).trim() : token.trim();
  const decoded = jwt.verify(cleanToken, secret, { algorithms: ['HS256'] });
  const userId = decoded.user_id ?? decoded.sub;
  if (!userId) {
    throw new Error('JWT token missing user_id claim');
  }
  return {
    id: String(userId),
    username: decoded.username || `user_${userId}`,
    role: decoded.role || 'buyer',
  };
}

module.exports = {
  ATOMIC_BID_LUA,
  parseCents,
  verifySocketJwt,
};
