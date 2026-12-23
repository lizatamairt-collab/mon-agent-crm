from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework.exceptions import ValidationError

from .audit import log
from .models import Application, Interview, PendingAction

STATUS_LABELS = dict(Application.Status.choices)
MAX_EMAIL = 1500


def clean_email_body(value):
    body = str(value or "").strip()
    if len(body) > MAX_EMAIL:
        raise ValidationError(f"L'e-mail est limité à {MAX_EMAIL} caractères.")
    return body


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
        body = clean_email_body(data.get("email_body"))
        payload = {"email_body": body} if body else {}
        summary = f"Refuser la candidature de {who}."
        if body:
            summary += " Un e-mail de refus est joint : relis-le avant de confirmer."

    else:
        raise ValidationError("Type d'action inconnu.")

    if reason:
        summary += f" Motif : {reason}"
    return PendingAction.objects.create(
        requested_by=user, application=application, action_type=action_type,
        payload=payload, summary=summary,
    )


def send_rejection_email(app, body, user):
    recipient = app.candidate.user.email
    if not recipient:
        return "Aucune adresse e-mail pour ce candidat : e-mail non envoyé."
    subject = f"Suite à votre candidature : {app.offer.title}"  # objet fixé par le code
    try:
        send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, [recipient], fail_silently=False)
    except Exception as exc:
        return f"E-mail non envoyé ({str(exc)[:80]})."
    log(user, "email.rejection", f"application:{app.id}", to=recipient, subject=subject)
    return f"E-mail de refus envoyé à {recipient}."


def execute_pending(pending_id, user, email_body=None):
    email_to_send = None
    with transaction.atomic():
        pending = (PendingAction.objects.select_for_update()
                   .select_related("application__candidate__user", "application__offer")
                   .get(pk=pending_id))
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
            # Le recruteur a pu modifier le brouillon dans le panneau
            body = (clean_email_body(email_body) if email_body is not None
                    else pending.payload.get("email_body", ""))
            if body:
                email_to_send = body

        app.save(update_fields=["status"])
        pending.status = PendingAction.Status.CONFIRMED
        pending.resolved_by = user
        pending.resolved_at = timezone.now()
        pending.result = result
        pending.save()
        log(user, f"pending.{pending.action_type}", f"application:{app.id}",
            old=old, new=app.status, pending=pending.id,
            requested_by=pending.requested_by_id, via="agent")

    # E-mail envoyé après la transaction : un échec d'envoi n'annule pas le refus
    if email_to_send:
        pending.result += " " + send_rejection_email(app, email_to_send, user)
        pending.save(update_fields=["result"])
    return pending