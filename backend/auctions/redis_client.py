import logging
import redis
from django.conf import settings

logger = logging.getLogger(__name__)


def get_redis_client():
    """Create a Redis client configured from settings.REDIS_URL."""
    return redis.Redis.from_url(settings.REDIS_URL, decode_responses=True)


def sync_auction_to_redis(auction):
    """Mirror active auction metadata and hot price into Redis for real-time validation."""
    try:
        client = get_redis_client()
        price_key = f"auction:{auction.id}:price"
        meta_key = f"auction:{auction.id}:meta"
        pipe = client.pipeline()
        pipe.setnx(price_key, str(auction.current_price or auction.starting_price))
        pipe.hset(
            meta_key,
            mapping={
                'status': auction.status,
                'end_time_ms': int(auction.end_time.timestamp() * 1000),
                'min_increment': str(auction.min_bid_increment),
                'seller_id': str(auction.seller_id),
            },
        )
        pipe.execute()
    except Exception as exc:
        logger.warning("Failed to sync auction %s to Redis: %s", auction.id, exc)
