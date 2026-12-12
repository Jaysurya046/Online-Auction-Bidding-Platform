from rest_framework import serializers
from accounts.serializers import ProfileSerializer
from .models import Auction, Bid, Transaction


class BidSerializer(serializers.ModelSerializer):
    bidder = ProfileSerializer(read_only=True)

    class Meta:
        model = Bid
        fields = '__all__'


class AuctionSerializer(serializers.ModelSerializer):
    seller = ProfileSerializer(read_only=True)
    winner = ProfileSerializer(read_only=True)
    bids = BidSerializer(many=True, read_only=True)

    class Meta:
        model = Auction
        fields = '__all__'
        read_only_fields = ('current_price', 'winner', 'created_at', 'updated_at')

    def validate(self, attrs):
        start_time = attrs.get('start_time', getattr(self.instance, 'start_time', None))
        end_time = attrs.get('end_time', getattr(self.instance, 'end_time', None))
        if start_time and end_time and end_time <= start_time:
            raise serializers.ValidationError({'end_time': 'end_time must be after start_time.'})
        return attrs


class TransactionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Transaction
        fields = '__all__'
        read_only_fields = ('auction', 'winner', 'amount', 'created_at')
