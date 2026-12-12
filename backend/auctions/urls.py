from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import AuctionViewSet, BidViewSet, HealthCheckView, TransactionViewSet

router = DefaultRouter()
router.register(r'listings', AuctionViewSet)
router.register(r'bids', BidViewSet)
router.register(r'transactions', TransactionViewSet)

urlpatterns = [
    path('health/', HealthCheckView.as_view(), name='health_check'),
    path('', include(router.urls)),
]
