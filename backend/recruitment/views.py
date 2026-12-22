from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.db import transaction
from django.db.models import Max
from django.http import FileResponse
from rest_framework import viewsets
from rest_framework.decorators import (action, api_view, authentication_classes,
                                       permission_classes)
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from .audit import log
from .models import (Application, AuditLog, CandidateProfile, CVVersion,
                     Interview, JobOffer, MatchResult)
from .permissions import RolePermission, role_of
from .serializers import (ApplicationSerializer, AuditLogSerializer,
                          CandidateProfileSerializer, CVVersionSerializer,
                          InterviewSerializer, JobOfferSerializer,
                          MatchResultSerializer, RegisterSerializer)

User = get_user_model()


def profile_of(user):
    profile, _ = CandidateProfile.objects.get_or_create(user=user)
    return profile


# ---------- Comptes ----------

@api_view(["POST"])
@authentication_classes([])      # route publique : ignore un éventuel jeton expiré
@permission_classes([AllowAny])
def register(request):
    """Inscription : crée un compte Candidat avec son profil."""
    serializer = RegisterSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    d = serializer.validated_data
    user = User.objects.create_user(
        username=d["username"], email=d["email"], password=d["password"]
    )
    user.groups.add(Group.objects.get(name="Candidate"))
    CandidateProfile.objects.create(user=user, full_name=d["full_name"])
    return Response({"detail": "Compte créé"}, status=201)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def me(request):
    return Response({
        "username": request.user.username,
        "role": role_of(request.user),
        "groups": list(request.user.groups.values_list("name", flat=True)),
    })


# ---------- Ressources ----------

class JobOfferViewSet(viewsets.ModelViewSet):
    serializer_class = JobOfferSerializer
    permission_classes = [RolePermission]
    role_access = {"admin": "rcud", "recruiter": "r", "candidate": "r"}

    def get_queryset(self):
        qs = JobOffer.objects.all()
        if role_of(self.request.user) == "candidate":
            qs = qs.filter(status=JobOffer.Status.OPEN)
        return qs

    def perform_create(self, serializer):
        offer = serializer.save(created_by=self.request.user)
        log(self.request.user, "offer.create", f"offer:{offer.id}")


class CandidateProfileViewSet(viewsets.ModelViewSet):
    serializer_class = CandidateProfileSerializer
    permission_classes = [RolePermission]
    role_access = {"candidate": "ru", "recruiter": "r", "admin": "rud"}

    def get_queryset(self):
        qs = CandidateProfile.objects.all()
        if role_of(self.request.user) == "candidate":
            qs = qs.filter(user=self.request.user)   # uniquement le sien
        return qs


class CVVersionViewSet(viewsets.ModelViewSet):
    serializer_class = CVVersionSerializer
    permission_classes = [RolePermission]
    parser_classes = [MultiPartParser, FormParser]
    role_access = {"candidate": "rc", "recruiter": "r", "admin": "r"}

    def get_queryset(self):
        qs = CVVersion.objects.all()
        if role_of(self.request.user) == "candidate":
            qs = qs.filter(candidate__user=self.request.user)
        return qs

    @transaction.atomic
    def perform_create(self, serializer):
        profile = profile_of(self.request.user)
        last = profile.cv_versions.aggregate(m=Max("version"))["m"] or 0
        profile.cv_versions.update(is_active=False)   # l'ancienne version est conservée
        cv = serializer.save(candidate=profile, version=last + 1, is_active=True)
        log(self.request.user, "cv.upload", f"cv:{cv.id}", version=cv.version)

    @action(detail=True, methods=["get"])
    def download(self, request, pk=None):
        cv = self.get_object()   # le queryset filtré protège l'accès
        log(request.user, "cv.download", f"cv:{cv.id}")
        return FileResponse(cv.file.open("rb"), as_attachment=True,
                            filename=f"cv_v{cv.version}.pdf")


class ApplicationViewSet(viewsets.ModelViewSet):
    serializer_class = ApplicationSerializer
    permission_classes = [RolePermission]
    role_access = {"candidate": "rc", "recruiter": "ru", "admin": "rud"}

    def get_queryset(self):
        qs = Application.objects.select_related("candidate", "offer", "cv_version")
        if role_of(self.request.user) == "candidate":
            qs = qs.filter(candidate__user=self.request.user)
        offer_id = self.request.query_params.get("offer")
        if offer_id:
            qs = qs.filter(offer_id=offer_id)
        return qs

    def perform_create(self, serializer):
        profile = profile_of(self.request.user)
        cv = profile.cv_versions.filter(is_active=True).first()
        if cv is None:
            raise ValidationError("Dépose d'abord un CV avant de postuler.")
        offer = serializer.validated_data["offer"]
        if offer.status != JobOffer.Status.OPEN:
            raise ValidationError("Cette offre est fermée.")
        if Application.objects.filter(candidate=profile, offer=offer).exists():
            raise ValidationError("Tu as déjà postulé à cette offre.")
        app = serializer.save(candidate=profile, cv_version=cv,
                              status=Application.Status.RECEIVED)
        log(self.request.user, "application.create", f"application:{app.id}")

    def perform_update(self, serializer):
        # Seul le statut est modifiable
        if set(self.request.data.keys()) - {"status"}:
            raise PermissionDenied("Seul le statut peut être modifié.")
        old = serializer.instance.status
        app = serializer.save()
        log(self.request.user, "application.status", f"application:{app.id}",
            old=old, new=app.status)


class MatchResultViewSet(viewsets.ModelViewSet):
    serializer_class = MatchResultSerializer
    permission_classes = [RolePermission]
    role_access = {"recruiter": "rc", "admin": "rcud"}

    def get_queryset(self):
        qs = MatchResult.objects.all()
        application_id = self.request.query_params.get("application")
        if application_id:
            qs = qs.filter(application_id=application_id)
        return qs


class InterviewViewSet(viewsets.ModelViewSet):
    serializer_class = InterviewSerializer
    permission_classes = [RolePermission]
    role_access = {"candidate": "r", "recruiter": "rcu", "admin": "rcud"}

    def get_queryset(self):
        qs = Interview.objects.all()
        if role_of(self.request.user) == "candidate":
            qs = qs.filter(application__candidate__user=self.request.user)
        return qs

    def perform_create(self, serializer):
        interview = serializer.save(created_by=self.request.user)
        log(self.request.user, "interview.create", f"interview:{interview.id}")


class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = AuditLogSerializer
    permission_classes = [RolePermission]
    role_access = {"admin": "r"}
    queryset = AuditLog.objects.all()