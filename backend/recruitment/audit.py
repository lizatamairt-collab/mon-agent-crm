from .models import AuditLog


def log(user, action, target, **details):
    AuditLog.objects.create(user=user, action=action, target=target, details=details)