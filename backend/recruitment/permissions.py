from rest_framework.permissions import BasePermission

METHOD_TO_ACTION = {
    "GET": "r", "HEAD": "r", "OPTIONS": "r",
    "POST": "c", "PUT": "u", "PATCH": "u", "DELETE": "d",
}


def role_of(user):
    if not user or not user.is_authenticated:
        return None
    if user.is_superuser:
        return "admin"
    names = set(user.groups.values_list("name", flat=True))
    for role in ("Admin", "Recruiter", "Candidate"):
        if role in names:
            return role.lower()
    return None


class RolePermission(BasePermission):
    def has_permission(self, request, view):
        role = role_of(request.user)
        if role is None:
            return False
        allowed = getattr(view, "role_access", {}).get(role, "")
        action = METHOD_TO_ACTION.get(request.method)
        return action is not None and action in allowed



class IsRecruiterOrAdmin(BasePermission):
    """Pour les actions réservées aux rôles RH (scores, classement)."""

    def has_permission(self, request, view):
        return role_of(request.user) in ("recruiter", "admin")