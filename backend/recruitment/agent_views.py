import re

import requests
from django.conf import settings
from django.http import StreamingHttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.negotiation import BaseContentNegotiation
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .actions import build_pending, execute_pending
from .audit import log
from .models import Application, CVVersion, PendingAction
from .permissions import IsRecruiterOrAdmin, RolePermission, role_of


# ---------- Recherche dans les CV (outil search_candidates) ----------

@api_view(["GET"])
@permission_classes([IsRecruiterOrAdmin])
def search_candidates(request):
    terms = [t for t in re.split(r"\s+", request.query_params.get("q", "").lower()) if len(t) >= 2][:5]
    if not terms:
        raise ValidationError("Le paramètre 'q' est obligatoire.")
    cvs = CVVersion.objects.filter(
        is_active=True, extraction_status="done"
    ).select_related("candidate")
    offer = request.query_params.get("offer")
    if offer:
        cvs = cvs.filter(candidate__applications__offer_id=offer).distinct()

    results = []
    for cv in cvs:
        text = cv.extracted_text
        lowered = text.lower()
        if all(term in lowered for term in terms):
            i = lowered.find(terms[0])
            snippet = " ".join(text[max(0, i - 80): i + 140].split())
            results.append({
                "candidate": cv.candidate.full_name,
                "cv_version": cv.version,
                "excerpt": snippet,
                "applications": [
                    {"application_id": a.id, "offer": a.offer.title}
                    for a in cv.candidate.applications.select_related("offer")
                ],
            })
    return Response(results[:10])


# ---------- Fiche d'une candidature (outil get_application) ----------

@api_view(["GET"])
@permission_classes([IsRecruiterOrAdmin])
def application_overview(request, pk):
    app = get_object_or_404(
        Application.objects.select_related("candidate", "offer", "cv_version"), pk=pk
    )
    data = app.cv_version.extracted_data or {}
    match = app.matches.order_by("-created_at").first()
    return Response({
        "application_id": app.id,
        "candidate": app.candidate.full_name,
        "offer": app.offer.title,
        "status": app.status,
        "cv_version": app.cv_version.version,
        "skills": [s.get("name", "") for s in data.get("skills", [])],
        "experiences": [f'{e.get("title", "")} {e.get("duration", "")}'.strip()
                        for e in data.get("experiences", [])],
        "projects": [p.get("name", "") for p in data.get("projects", [])],
        "languages": [f'{l.get("name", "")} {l.get("level", "")}'.strip()
                      for l in data.get("languages", [])],
        "score": match.score if match else None,
        "criteria": [
            {"criterion": c["criterion"], "status": c["status"], "evidence": c.get("evidence", "")}
            for c in (match.criteria if match else [])
        ],
    })


# ---------- Actions en attente de confirmation ----------

class PendingActionSerializer(serializers.ModelSerializer):
    candidate_name = serializers.CharField(source="application.candidate.full_name", read_only=True)
    offer_title = serializers.CharField(source="application.offer.title", read_only=True)

    class Meta:
        model = PendingAction
        fields = ("id", "action_type", "application", "candidate_name", "offer_title",
                  "summary", "payload", "status", "result", "created_at", "resolved_at")
        read_only_fields = fields


class PendingActionViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin,
                           viewsets.GenericViewSet):
    serializer_class = PendingActionSerializer
    permission_classes = [RolePermission]
    role_access = {"recruiter": "rc", "admin": "rc"}

    def get_queryset(self):
        qs = PendingAction.objects.select_related("application__candidate", "application__offer")
        if role_of(self.request.user) != "admin":
            qs = qs.filter(requested_by=self.request.user)   # chacun ses propositions
        status = self.request.query_params.get("status")
        if status:
            qs = qs.filter(status=status)
        return qs

    def create(self, request):
        try:
            application_id = int(request.data.get("application"))
        except (TypeError, ValueError):
            raise ValidationError("Champ 'application' invalide.")
        application = get_object_or_404(Application, pk=application_id)
        pending = build_pending(request.user, application, request.data.get("action_type"), request.data)
        log(request.user, "pending.create", f"pending:{pending.id}", type=pending.action_type)
        return Response(self.get_serializer(pending).data, status=201)

    @action(detail=True, methods=["post"])
    def confirm(self, request, pk=None):
        email_body = request.data.get("email_body")  # brouillon éventuellement modifié
        pending = execute_pending(self.get_object().pk, request.user, email_body)
        return Response(self.get_serializer(pending).data)

    
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        pending = self.get_object()
        if pending.status != PendingAction.Status.PENDING:
            raise ValidationError("Cette action n'est plus en attente.")
        pending.status = PendingAction.Status.CANCELLED
        pending.resolved_by = request.user
        pending.resolved_at = timezone.now()
        pending.save()
        log(request.user, "pending.cancel", f"pending:{pending.id}")
        return Response(self.get_serializer(pending).data)


# ---------- Relais vers le service agent (streaming) ----------

class IgnoreNegotiation(BaseContentNegotiation):
    """Le client demande text/event-stream : DRF répondrait 406 sans cette classe."""

    def select_parser(self, request, parsers):
        return parsers[0]

    def select_renderer(self, request, renderers, format_suffix=None):
        return (renderers[0], renderers[0].media_type)


class AgentProxyView(APIView):
    permission_classes = [IsAuthenticated]
    content_negotiation_class = IgnoreNegotiation

    def post(self, request):
        role = role_of(request.user)
        if role is None:
            raise PermissionDenied("Aucun rôle attribué.")
        token = request.META.get("HTTP_AUTHORIZATION", "").removeprefix("Bearer ").strip()
        try:
            upstream = requests.post(
                f"{settings.AGENT_SERVICE_URL}/agent",
                data=request.body,
                headers={
                    "Content-Type": "application/json",
                    "Accept": "text/event-stream",
                    "X-Internal-Key": settings.INTERNAL_API_KEY,
                    "X-User-Token": token,
                    "X-User-Role": role,
                },
                stream=True,
                timeout=(5, 300),
            )
        except requests.RequestException as exc:
            return Response({"detail": f"Service agent indisponible : {str(exc)[:100]}"}, status=502)

        def stream():
            try:
                yield from upstream.iter_content(chunk_size=None)  # transmis dès l'arrivée
            finally:
                upstream.close()

        response = StreamingHttpResponse(
            stream(),
            status=upstream.status_code,
            content_type=upstream.headers.get("Content-Type", "text/event-stream"),
        )
        response["Cache-Control"] = "no-cache"
        response["X-Accel-Buffering"] = "no"
        return response