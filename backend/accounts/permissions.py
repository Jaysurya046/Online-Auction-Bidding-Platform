from rest_framework import permissions


def is_admin_user(user):
    """Return True when the authenticated user has admin privileges."""
    return bool(
        user
        and user.is_authenticated
        and (getattr(user, 'role', None) == 'admin' or user.is_staff or user.is_superuser)
    )


class IsSellerOrAdmin(permissions.BasePermission):
    """Allow safe reads to everyone, but restrict writes to sellers or admins."""

    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True
        return bool(
            request.user
            and request.user.is_authenticated
            and (getattr(request.user, 'role', None) in ('seller', 'admin') or is_admin_user(request.user))
        )


class IsAuctionOwnerOrAdmin(permissions.BasePermission):
    """Restrict auction mutations to the owning seller or an administrator."""

    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS:
            return True
        return obj.seller_id == request.user.id or is_admin_user(request.user)


class IsTransactionParticipantOrAdmin(permissions.BasePermission):
    """Restrict transaction access to the auction winner, seller, or an admin."""

    def has_object_permission(self, request, view, obj):
        if is_admin_user(request.user):
            return True
        return obj.winner_id == request.user.id or obj.auction.seller_id == request.user.id
