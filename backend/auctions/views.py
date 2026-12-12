from django.db import connection
from django.db.models import Q
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import (
    IsAuctionOwnerOrAdmin,
    IsSellerOrAdmin,
    IsTransactionParticipantOrAdmin,
    is_admin_user,
)
from .models import Auction, Bid, Transaction
from .redis_client import get_redis_client, sync_auction_to_redis
from .serializers import AuctionSerializer, BidSerializer, TransactionSerializer
from .services import close_auction


class AuctionViewSet(viewsets.ModelViewSet):
    queryset = Auction.objects.select_related('seller', 'winner').prefetch_related('bids__bidder').order_by('-created_at')
    serializer_class = AuctionSerializer
    permission_classes = [IsSellerOrAdmin, IsAuctionOwnerOrAdmin]

    def perform_create(self, serializer):
        auction = serializer.save(seller=self.request.user)
        sync_auction_to_redis(auction)

    def perform_update(self, serializer):
        auction = serializer.save()
        sync_auction_to_redis(auction)

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated, IsAuctionOwnerOrAdmin])
    def close(self, request, pk=None):
        """Close an auction, select the highest bidder, and generate a settlement transaction."""
        auction = self.get_object()
        closed_auction, tx = close_auction(auction.id)
        return Response(
            {
                'auction': AuctionSerializer(closed_auction).data,
                'transaction': TransactionSerializer(tx).data if tx else None,
            },
            status=status.HTTP_200_OK,
        )


class BidViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Bid.objects.select_related('bidder', 'auction').order_by('-timestamp')
    serializer_class = BidSerializer
    permission_classes = [permissions.IsAuthenticated]


class TransactionViewSet(viewsets.ModelViewSet):
    queryset = Transaction.objects.select_related('auction', 'winner').order_by('-created_at')
    serializer_class = TransactionSerializer
    permission_classes = [permissions.IsAuthenticated, IsTransactionParticipantOrAdmin]

    def get_queryset(self):
        qs = super().get_queryset()
        if is_admin_user(self.request.user):
            return qs
        return qs.filter(Q(winner=self.request.user) | Q(auction__seller=self.request.user))


class HealthCheckView(APIView):
    """Liveness and dependency readiness endpoint for orchestrators and load balancers."""

    permission_classes = [permissions.AllowAny]
    throttle_classes = []

    def get(self, request):
        checks = {'database': 'ok', 'redis': 'ok'}
        http_status = status.HTTP_200_OK

        try:
            connection.ensure_connection()
        except Exception as exc:
            checks['database'] = f'error: {exc}'
            http_status = status.HTTP_503_SERVICE_UNAVAILABLE

        try:
            get_redis_client().ping()
        except Exception as exc:
            checks['redis'] = f'error: {exc}'
            http_status = status.HTTP_503_SERVICE_UNAVAILABLE

        return Response({'status': 'healthy' if http_status == 200 else 'degraded', 'checks': checks}, status=http_status)
