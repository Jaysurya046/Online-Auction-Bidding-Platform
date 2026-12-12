import os
from datetime import timedelta
import django
from django.utils import timezone

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'auction_core.settings')
django.setup()

from accounts.models import User
from auctions.models import Auction
from auctions.redis_client import sync_auction_to_redis


def seed():
    if not User.objects.filter(username='admin').exists():
        User.objects.create_superuser('admin', 'admin@example.com', 'admin123', role='admin')
        print('Created superuser: admin/admin123')

    seller, _ = User.objects.get_or_create(username='seller1', defaults={'role': 'seller'})
    seller.set_password('seller123')
    seller.save()

    buyer, _ = User.objects.get_or_create(username='buyer1', defaults={'role': 'buyer'})
    buyer.set_password('buyer123')
    buyer.save()

    auctions_data = [
        {'title': 'Cyber-Punk Watch V1', 'starting_price': 1000, 'description': 'A rare timepiece from the future.'},
        {'title': 'Neural Link Console', 'starting_price': 5000, 'description': 'Direct brain-to-game interface.'},
        {'title': 'Virtual Real Estate #402', 'starting_price': 10000, 'description': 'Prime location in the Metaverse.'},
        {'title': 'Void Space Sneakers', 'starting_price': 500, 'description': 'They float. Literally.'},
    ]

    for item in auctions_data:
        auction, _ = Auction.objects.get_or_create(
            title=item['title'],
            defaults={
                'description': item['description'],
                'starting_price': item['starting_price'],
                'current_price': item['starting_price'],
                'start_time': timezone.now(),
                'end_time': timezone.now() + timedelta(days=7),
                'seller': seller,
                'status': 'active',
            },
        )
        sync_auction_to_redis(auction)
    print('Seed data created successfully.')


if __name__ == '__main__':
    seed()
