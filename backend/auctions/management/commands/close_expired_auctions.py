import signal
import time
from django.core.management.base import BaseCommand
from django.utils import timezone
from auctions.models import Auction
from auctions.services import close_auction


class Command(BaseCommand):
    help = 'Closes expired active auctions, selects winners, and creates settlement transactions'

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._running = True

    def add_arguments(self, parser):
        parser.add_argument(
            '--watch',
            action='store_true',
            help='Continuously poll for expired auctions every --interval seconds.',
        )
        parser.add_argument('--interval', type=int, default=10, help='Polling interval in seconds.')

    def _handle_shutdown(self, signum, _frame):
        self.stdout.write(self.style.WARNING(f'Received signal {signum}; stopping settlement loop...'))
        self._running = False

    def settle_once(self):
        expired_ids = list(
            Auction.objects.filter(status='active', end_time__lte=timezone.now()).values_list('id', flat=True)
        )
        for auction_id in expired_ids:
            auction, tx = close_auction(auction_id)
            winner_name = auction.winner.username if auction.winner else 'none'
            tx_info = f'tx={tx.id}' if tx else 'no_bids'
            self.stdout.write(self.style.SUCCESS(f'Closed auction {auction.id} (winner={winner_name}, {tx_info})'))
        return len(expired_ids)

    def handle(self, *args, **options):
        signal.signal(signal.SIGINT, self._handle_shutdown)
        signal.signal(signal.SIGTERM, self._handle_shutdown)

        if not options.get('watch'):
            self.settle_once()
            return

        interval = max(1, options['interval'])
        self.stdout.write(self.style.SUCCESS(f'Started auction settlement watcher (interval={interval}s)...'))
        while self._running:
            self.settle_once()
            time.sleep(interval)
