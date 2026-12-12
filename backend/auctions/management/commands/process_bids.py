import json
import signal
import time
from django.core.management.base import BaseCommand
from auctions.redis_client import get_redis_client
from auctions.services import process_queued_bid

BID_QUEUE_KEY = 'bid_queue'
BID_PROCESSING_KEY = 'bid_queue:processing'
BID_DLQ_KEY = 'bid_dead_letter_queue'


class Command(BaseCommand):
    help = 'Resiliently processes queued bids from Redis into PostgreSQL with DLQ fallback'

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._running = True

    def add_arguments(self, parser):
        parser.add_argument(
            '--once',
            action='store_true',
            help='Drain currently queued bids and exit (useful for testing/batch runs).',
        )

    def _handle_shutdown(self, signum, _frame):
        self.stdout.write(self.style.WARNING(f'Received signal {signum}; finishing current bid before exit...'))
        self._running = False

    def _move_to_dlq(self, client, raw_payload, reason):
        envelope = json.dumps({'raw': raw_payload, 'reason': reason})
        client.lpush(BID_DLQ_KEY, envelope)

    def process_one(self, client, timeout=2):
        """Pop one bid reliably into a processing list, persist it, then ACK."""
        raw_payload = client.brpoplpush(BID_QUEUE_KEY, BID_PROCESSING_KEY, timeout=timeout)
        if raw_payload is None:
            return False

        try:
            bid_data = json.loads(raw_payload)
            accepted, reason = process_queued_bid(
                auction_id=bid_data['auctionId'],
                user_id=bid_data['userId'],
                raw_amount=bid_data['amount'],
            )
            if accepted:
                self.stdout.write(
                    self.style.SUCCESS(
                        f"Persisted bid {bid_data['amount']} for auction {bid_data['auctionId']} by user {bid_data['userId']}"
                    )
                )
            else:
                self.stdout.write(
                    self.style.WARNING(f"Rejected bid for auction {bid_data.get('auctionId')}: {reason}")
                )
        except Exception as exc:
            self.stderr.write(self.style.ERROR(f'Failed processing bid ({exc}); moving to DLQ'))
            self._move_to_dlq(client, raw_payload, str(exc))
        finally:
            client.lrem(BID_PROCESSING_KEY, 1, raw_payload)

        return True

    def handle(self, *args, **options):
        signal.signal(signal.SIGINT, self._handle_shutdown)
        signal.signal(signal.SIGTERM, self._handle_shutdown)

        client = get_redis_client()
        self.stdout.write(self.style.SUCCESS('Started resilient bid worker...'))

        if options.get('once'):
            while self.process_one(client, timeout=1):
                pass
            return

        while self._running:
            try:
                self.process_one(client, timeout=2)
            except Exception as exc:
                self.stderr.write(self.style.ERROR(f'Redis worker loop error: {exc}'))
                time.sleep(2)
