from django.contrib import admin
from .models import Auction, Bid, Transaction


@admin.register(Auction)
class AuctionAdmin(admin.ModelAdmin):
    list_display = ('id', 'title', 'seller', 'current_price', 'status', 'end_time', 'winner')
    list_filter = ('status',)
    search_fields = ('title', 'seller__username')


@admin.register(Bid)
class BidAdmin(admin.ModelAdmin):
    list_display = ('id', 'auction', 'bidder', 'amount', 'timestamp')
    list_filter = ('timestamp',)


@admin.register(Transaction)
class TransactionAdmin(admin.ModelAdmin):
    list_display = ('id', 'auction', 'winner', 'amount', 'paid', 'created_at')
    list_filter = ('paid',)
