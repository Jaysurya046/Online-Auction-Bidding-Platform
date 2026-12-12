from decimal import Decimal, InvalidOperation
from django.db import transaction
from django.utils import timezone
from accounts.models import User
from .models import Auction, Bid, Transaction
from .redis_client import sync_auction_to_redis


def process_queued_bid(auction_id, user_id, raw_amount):
    """Validate and persist a queued bid inside a row-locked DB transaction.

    Returns a tuple of (accepted: bool, reason: str).
    """
    try:
        amount = Decimal(str(raw_amount))
    except (InvalidOperation, TypeError, ValueError):
        return False, 'invalid_amount'

    with transaction.atomic():
        auction = Auction.objects.select_for_update().get(id=auction_id)
        now = timezone.now()

        if auction.status != 'active':
            return False, f'auction_not_active:{auction.status}'
        if now > auction.end_time:
            return False, 'auction_expired'
        if int(user_id) == auction.seller_id:
            return False, 'seller_cannot_bid'

        bidder = User.objects.get(id=user_id)
        current = auction.current_price if auction.current_price is not None else auction.starting_price
        has_bids = Bid.objects.filter(auction=auction).exists()

        if has_bids:
            min_required = current + auction.min_bid_increment
            if amount < min_required:
                return False, 'bid_too_low'
        elif amount < current:
            return False, 'bid_below_starting_price'

        Bid.objects.create(auction=auction, bidder=bidder, amount=amount)
        auction.current_price = amount
        auction.save(update_fields=['current_price', 'updated_at'])
        return True, 'accepted'


def close_auction(auction_id):
    """Atomically close an auction, determine the winning bid, and create a Transaction."""
    with transaction.atomic():
        auction = Auction.objects.select_for_update().get(id=auction_id)
        if auction.status == 'closed':
            existing_tx = getattr(auction, 'transaction', None)
            return auction, existing_tx

        highest_bid = auction.bids.select_related('bidder').order_by('-amount', 'timestamp').first()
        auction.status = 'closed'

        tx = None
        if highest_bid:
            auction.winner = highest_bid.bidder
            auction.current_price = highest_bid.amount
            tx, _ = Transaction.objects.get_or_create(
                auction=auction,
                defaults={
                    'winner': highest_bid.bidder,
                    'amount': highest_bid.amount,
                },
            )

        auction.save(update_fields=['status', 'winner', 'current_price', 'updated_at'])

    sync_auction_to_redis(auction)
    return auction, tx
