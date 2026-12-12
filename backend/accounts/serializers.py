from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from .models import User


class UserSerializer(serializers.ModelSerializer):
    """Serializer for public user registration (blocks self-assigning admin)."""

    password = serializers.CharField(write_only=True, min_length=8)

    class Meta:
        model = User
        fields = ('id', 'username', 'email', 'role', 'bio', 'avatar', 'password')

    def validate_role(self, value):
        if value not in ('buyer', 'seller'):
            raise serializers.ValidationError("Self-registration is only permitted for 'buyer' or 'seller' roles.")
        return value

    def create(self, validated_data):
        return User.objects.create_user(**validated_data)


class ProfileSerializer(serializers.ModelSerializer):
    """Serializer for authenticated profile retrieval and updates with immutable role."""

    class Meta:
        model = User
        fields = ('id', 'username', 'email', 'role', 'bio', 'avatar')
        read_only_fields = ('id', 'username', 'role')


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    """Embed role and username claims inside JWT tokens for downstream verification."""

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token['username'] = user.username
        token['role'] = user.role
        return token
