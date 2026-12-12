from datetime import timedelta
from decimal import Decimal
import json
from unittest.mock import MagicMock, patch
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from auctions.management.commands.close_expired_auctions import Command as CloseExpiredCommand
from auctions.management.commands.process_bids import Command as ProcessBidsCommand
from auctions.models import Auction, Bid, Transaction
from auctions.services import close_auction, process_queued_bid


class AuctionHardeningTests(APITestCase):
    def setUp(self):
        self.seller = User.objects.create_user(username='seller_u', password='Password123!', role='seller')
        self.other_seller = User.objects.create_user(username='seller_2', password='Password123!', role='seller')
        self.buyer = User.objects.create_user(username='buyer_u', password='Password123!', role='buyer')
        self.auction = Auction.objects.create(
            title='Hardened Item',
            description='Test item',
            starting_price=Decimal('100.00'),
            current_price=Decimal('100.00'),
            min_bid_increment=Decimal('5.00'),
            start_time=timezone.now() - timedelta(hours=1),
            end_time=timezone.now() + timedelta(hours=2),
            seller=self.seller,
            status='active',
        )

    def test_buyer_cannot_create_auction(self):
        self.client.force_authenticate(user=self.buyer)
        res = self.client.post(
            reverse('auction-list'),
            {
                'title': 'Unauthorized',
                'description': 'Nope',
                'starting_price': '50.00',
                'start_time': timezone.now().isoformat(),
                'end_time': (timezone.now() + timedelta(days=1)).isoformat(),
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_other_seller_cannot_modify_or_close_auction(self):
        self.client.force_authenticate(user=self.other_seller)
        res = self.client.post(reverse('auction-close', args=[self.auction.id]))
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_bid_processing_and_atomic_settlement(self):
        accepted1, reason1 = process_queued_bid(self.auction.id, self.buyer.id, '105.00')
        self.assertTrue(accepted1, reason1)

        # Lower than current_price + min_bid_increment (105 + 5 = 110) must fail
        accepted2, reason2 = process_queued_bid(self.auction.id, self.buyer.id, '107.00')
        self.assertFalse(accepted2)
        self.assertEqual(reason2, 'bid_too_low')

        # Seller cannot bid on own auction
        accepted3, reason3 = process_queued_bid(self.auction.id, self.seller.id, '200.00')
        self.assertFalse(accepted3)
        self.assertEqual(reason3, 'seller_cannot_bid')

        closed, tx = close_auction(self.auction.id)
        self.assertEqual(closed.status, 'closed')
        self.assertEqual(closed.winner_id, self.buyer.id)
        self.assertIsNotNone(tx)
        self.assertEqual(tx.amount, Decimal('105.00'))
        self.assertEqual(Transaction.objects.filter(auction=self.auction).count(), 1)

    def test_worker_routes_malformed_payload_to_dlq(self):
        fake_redis = MagicMock()
        fake_redis.brpoplpush.side_effect = ['{bad-json', None]
        cmd = ProcessBidsCommand()
        processed = cmd.process_one(fake_redis, timeout=1)
        self.assertTrue(processed)
        fake_redis.lpush.assert_called_once()
        dlq_key, envelope = fake_redis.lpush.call_args[0]
        self.assertEqual(dlq_key, 'bid_dead_letter_queue')
        self.assertEqual(json.loads(envelope)['raw'], '{bad-json')
        fake_redis.lrem.assert_called_once()

    def test_close_expired_auctions_command_settles_expired_only(self):
        expired = Auction.objects.create(
            title='Expired Item',
            description='Done',
            starting_price=Decimal('50.00'),
            current_price=Decimal('75.00'),
            start_time=timezone.now() - timedelta(days=2),
            end_time=timezone.now() - timedelta(minutes=1),
            seller=self.seller,
            status='active',
        )
        Bid.objects.create(auction=expired, bidder=self.buyer, amount=Decimal('75.00'))
        with patch('auctions.services.sync_auction_to_redis'):
            count = CloseExpiredCommand().settle_once()
        self.assertEqual(count, 1)
        expired.refresh_from_db()
        self.assertEqual(expired.status, 'closed')
        self.assertEqual(expired.winner_id, self.buyer.id)
