from django.contrib.auth import get_user_model, password_validation
from django.contrib.auth.models import Group
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Count, ProtectedError
from django.shortcuts import get_object_or_404
from rest_framework import viewsets
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import BasePermission
from rest_framework.response import Response

from .audit import log
from .matching import build_summary, compute_score
from .models import (Application, AuditLog, CandidateProfile, CVVersion,
                     JobOffer, MatchResult, PendingAction, ScoringConfig)
from .permissions import role_of

User = get_user_model()
ROLES = {"candidate": "Candidate", "recruiter": "Recruiter", "admin": "Admin"}
WEIGHT_KEYS = ("required", "nice", "experience", "education")


class IsAdminRole(BasePermission):
    def has_permission(self, request, view):
        return role_of(request.user) == "admin"


# ---------- Utilisateurs ----------

def user_data(u):
    profile = getattr(u, "candidate_profile", None)
    return {
        "id": u.id,
        "username": u.username,
        "email": u.email,
        "full_name": profile.full_name if profile else "",
        "role": role_of(u),
        "is_active": u.is_active,
        "is_superuser": u.is_superuser,
        "date_joined": u.date_joined,
        "last_login": u.last_login,
    }


def other_active_admins(exclude_id):
    return sum(
        1 for u in User.objects.filter(is_active=True).exclude(pk=exclude_id)
        if role_of(u) == "admin"
    )


def guard(request, user):
    if user.is_superuser:
        raise ValidationError("Compte super-utilisateur : à gérer dans l'administration Django.")
    if user.pk == request.user.pk:
        raise ValidationError("Tu ne peux pas modifier ou supprimer ton propre compte ici.")


class UserAdminViewSet(viewsets.ViewSet):
    permission_classes = [IsAdminRole]

    def list(self, request):
        users = User.objects.all().order_by("username")
        return Response([user_data(u) for u in users])

    def create(self, request):
        data = request.data
        username = str(data.get("username", "")).strip()
        role = data.get("role")
        if role not in ROLES:
            raise ValidationError("Rôle invalide.")
        if not username or User.objects.filter(username=username).exists():
            raise ValidationError("Nom d'utilisateur vide ou déjà utilisé.")
        password = str(data.get("password", ""))
        try:
            password_validation.validate_password(password)
        except DjangoValidationError as exc:
            raise ValidationError(list(exc.messages))
        with transaction.atomic():
            user = User.objects.create_user(
                username=username, email=str(data.get("email", "")), password=password
            )
            user.groups.add(Group.objects.get(name=ROLES[role]))
            if role == "candidate":
                CandidateProfile.objects.create(
                    user=user, full_name=str(data.get("full_name", "")) or username
                )
        log(request.user, "user.create", f"user:{user.id}", username=username, role=role)
        return Response(user_data(user), status=201)

    def partial_update(self, request, pk=None):
        user = get_object_or_404(User, pk=pk)
        guard(request, user)
        old_role = role_of(user)
        role = request.data.get("role")
        active = request.data.get("is_active")

        with transaction.atomic():
            if role is not None:
                if role not in ROLES:
                    raise ValidationError("Rôle invalide.")
                if old_role == "admin" and role != "admin" and other_active_admins(user.pk) == 0:
                    raise ValidationError("Impossible : ce serait le dernier administrateur actif.")
                user.groups.remove(*Group.objects.filter(name__in=ROLES.values()))
                user.groups.add(Group.objects.get(name=ROLES[role]))
                if role == "candidate":
                    CandidateProfile.objects.get_or_create(
                        user=user, defaults={"full_name": user.username}
                    )
                log(request.user, "user.role", f"user:{user.id}", old=old_role, new=role)
            if active is not None:
                active = bool(active)
                if not active and old_role == "admin" and other_active_admins(user.pk) == 0:
                    raise ValidationError("Impossible : ce serait le dernier administrateur actif.")
                user.is_active = active
                user.save(update_fields=["is_active"])
                log(request.user, "user.activate" if active else "user.deactivate", f"user:{user.id}")
        return Response(user_data(User.objects.get(pk=user.pk)))

    def destroy(self, request, pk=None):
        user = get_object_or_404(User, pk=pk)
        guard(request, user)
        if role_of(user) == "admin" and other_active_admins(user.pk) == 0:
            raise ValidationError("Impossible : ce serait le dernier administrateur actif.")
        username = user.username
        cvs = list(CVVersion.objects.filter(candidate__user=user))
        try:
            with transaction.atomic():
                # Les candidatures protègent leur CV : on les supprime d'abord
                Application.objects.filter(candidate__user=user).delete()
                user.delete()
        except ProtectedError:
            raise ValidationError("Suppression impossible : des données protégées sont liées à ce "
                                  "compte. Désactive-le plutôt.")
        for cv in cvs:
            cv.file.delete(save=False)  # supprime aussi les fichiers PDF du disque
        log(request.user, "user.delete", f"user:{pk}", username=username)
        return Response(status=204)


# ---------- Tableau de bord ----------

@api_view(["GET"])
@permission_classes([IsAdminRole])
def admin_stats(request):
    users = {"candidate": 0, "recruiter": 0, "admin": 0, "none": 0}
    for u in User.objects.filter(is_active=True):
        users[role_of(u) or "none"] += 1
    return Response({
        "users": users,
        "offers": JobOffer.objects.count(),
        "open_offers": JobOffer.objects.filter(status="open").count(),
        "total_applications": Application.objects.count(),
        "applications": {r["status"]: r["n"] for r in
                         Application.objects.values("status").annotate(n=Count("id"))},
        "cv_status": {r["extraction_status"]: r["n"] for r in
                      CVVersion.objects.values("extraction_status").annotate(n=Count("id"))},
        "pending_actions": PendingAction.objects.filter(status="pending").count(),
        "evaluations": MatchResult.objects.count(),
    })


# ---------- Journal d'audit ----------

@api_view(["GET"])
@permission_classes([IsAdminRole])
def audit_feed(request):
    qs = AuditLog.objects.select_related("user")
    action = request.query_params.get("action")
    username = request.query_params.get("user")
    if action:
        qs = qs.filter(action__icontains=action)
    if username:
        qs = qs.filter(user__username__icontains=username)
    try:
        limit = min(int(request.query_params.get("limit", 100)), 500)
    except ValueError:
        limit = 100
    return Response([
        {
            "id": entry.id,
            "created_at": entry.created_at,
            "user": entry.user.username if entry.user else None,
            "action": entry.action,
            "target": entry.target,
            "details": entry.details,
        }
        for entry in qs[:limit]
    ])


# ---------- Paramètres : grille de score ----------

@api_view(["GET", "PUT"])
@permission_classes([IsAdminRole])
def scoring_config(request):
    config = ScoringConfig.current()
    if request.method == "PUT":
        try:
            values = {key: int(request.data.get(key)) for key in WEIGHT_KEYS}
        except (TypeError, ValueError):
            raise ValidationError("Les quatre poids doivent être des entiers.")
        if any(v < 0 or v > 100 for v in values.values()) or sum(values.values()) != 100:
            raise ValidationError("Chaque poids est compris entre 0 et 100 et le total doit faire 100.")
        old = config.weights()
        for key, value in values.items():
            setattr(config, key, value)
        config.updated_by = request.user
        config.save()
        log(request.user, "scoring.update", "scoring", old=old, new=values)
    return Response({**config.weights(), "updated_at": config.updated_at})


@api_view(["POST"])
@permission_classes([IsAdminRole])
def recompute_scores(request):
    """Recalcule tous les scores à partir des critères déjà évalués : aucun appel au LLM."""
    weights = ScoringConfig.current().weights()
    count = 0
    for match in MatchResult.objects.all():
        score = compute_score(match.criteria, weights)
        match.score = score
        match.summary = build_summary(score, match.criteria, weights)
        match.save(update_fields=["score", "summary"])
        count += 1
    log(request.user, "scoring.recompute", "scoring", count=count, weights=weights)
    return Response({"recomputed": count})