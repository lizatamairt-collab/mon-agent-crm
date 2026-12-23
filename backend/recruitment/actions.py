from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework.exceptions import ValidationError

from .audit import log
from .models import Application, Interview, PendingAction

STATUS_LABELS = dict(Application.Status.choices)


def build_pending(user, application, action_type, data):
    reason = str(data.get("reason", ""))[:300]
    who = f"{application.candidate.full_name} ({application.offer.title})"

    if action_type == PendingAction.Type.CHANGE_STATUS:
        new_status = data.get("new_status")
        if new_status not in STATUS_LABELS or new_status in ("rejected", "interview_scheduled"):
            raise ValidationError(
                "Statut invalide. Valeurs possibles : received, under_review, shortlisted, "
                "accepted. Pour un refus ou un entretien, utilise les actions dédiées."
            )
        payload = {"new_status": new_status}
        summary = (f"Changer le statut de {who} : {STATUS_LABELS[application.status]} "
                   f"→ {STATUS_LABELS[new_status]}.")

    elif action_type == PendingAction.Type.SCHEDULE_INTERVIEW:
        when = parse_datetime(str(data.get("scheduled_at", "")))
        if when is None:
            raise ValidationError("Date invalide. Format attendu : AAAA-MM-JJTHH:MM (ex. 2027-01-12T10:00).")
        if timezone.is_naive(when):
            when = timezone.make_aware(when)
        if when <= timezone.now():
            raise ValidationError("La date de l'entretien doit être dans le futur.")
        payload = {"scheduled_at": when.isoformat()}
        local = timezone.localtime(when).strftime("%d/%m/%Y à %H:%M")
        summary = f"Planifier un entretien avec {who} le {local}."

    elif action_type == PendingAction.Type.REJECT:
        payload = {}
        summary = f"Refuser la candidature de {who}."

    else:
        raise ValidationError("Type d'action inconnu.")

    if reason:
        summary += f" Motif : {reason}"
    return PendingAction.objects.create(
        requested_by=user, application=application, action_type=action_type,
        payload=payload, summary=summary,
    )


def execute_pending(pending_id, user):
    with transaction.atomic():
        pending = (PendingAction.objects.select_for_update()
                   .select_related("application").get(pk=pending_id))
        if pending.status != PendingAction.Status.PENDING:
            raise ValidationError("Cette action n'est plus en attente.")
        app = pending.application
        old = app.status

        if pending.action_type == PendingAction.Type.CHANGE_STATUS:
            app.status = pending.payload["new_status"]
            result = f"Statut modifié : {STATUS_LABELS[old]} → {STATUS_LABELS[app.status]}."
        elif pending.action_type == PendingAction.Type.SCHEDULE_INTERVIEW:
            Interview.objects.create(
                application=app,
                scheduled_at=parse_datetime(pending.payload["scheduled_at"]),
                status=Interview.Status.CONFIRMED,
                created_by=user,
            )
            app.status = Application.Status.INTERVIEW
            result = "Entretien planifié."
        else:
            app.status = Application.Status.REJECTED
            result = "Candidature refusée."

        app.save(update_fields=["status"])
        pending.status = PendingAction.Status.CONFIRMED
        pending.resolved_by = user
        pending.resolved_at = timezone.now()
        pending.result = result
        pending.save()
        log(user, f"pending.{pending.action_type}", f"application:{app.id}",
            old=old, new=app.status, pending=pending.id,
            requested_by=pending.requested_by_id, via="agent")
    return pending