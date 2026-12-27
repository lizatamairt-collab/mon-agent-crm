import re

from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .audit import log
from .models import AssistantSettings
from .permissions import role_of

STAFF_PERSONAS = {"analyste", "charge", "coordinateur", "conseiller"}
CANDIDATE_PERSONAS = {"coach", "suivi", "guide"}
DEFAULT_PERSONA = {"candidate": "suivi", "recruiter": "analyste", "admin": "analyste"}
TONES = {"professionnel", "chaleureux", "formel"}
LANGUAGES = {"fr", "en"}
# Le nom est injecté dans le prompt : lettres, chiffres, espace, tiret, apostrophe seulement
NAME_RE = re.compile(r"[\w][\w' -]{0,29}")


def payload(settings, role):
    return {
        "name": settings.name,
        "persona": settings.persona,
        "tone": settings.tone,
        "language": settings.language,
        "role": role,
    }


@api_view(["GET", "PUT"])
@permission_classes([IsAuthenticated])
def assistant_settings(request):
    role = role_of(request.user)
    if role is None:
        raise PermissionDenied("Aucun rôle attribué.")
    allowed = CANDIDATE_PERSONAS if role == "candidate" else STAFF_PERSONAS

    settings, _ = AssistantSettings.objects.get_or_create(
        user=request.user, defaults={"persona": DEFAULT_PERSONA[role]}
    )
    if settings.persona not in allowed:  # rôle modifié depuis le dernier enregistrement
        settings.persona = DEFAULT_PERSONA[role]
        settings.save(update_fields=["persona"])

    if request.method == "PUT":
        name = " ".join(str(request.data.get("name", "")).split())
        persona = request.data.get("persona")
        tone = request.data.get("tone")
        language = request.data.get("language")
        if not NAME_RE.fullmatch(name):
            raise ValidationError("Nom invalide : 1 à 30 caractères (lettres, chiffres, espace, tiret, apostrophe).")
        if persona not in allowed:
            raise ValidationError("Persona invalide pour ton rôle.")
        if tone not in TONES:
            raise ValidationError("Ton invalide.")
        if language not in LANGUAGES:
            raise ValidationError("Langue invalide.")
        settings.name, settings.persona = name, persona
        settings.tone, settings.language = tone, language
        settings.save()
        log(request.user, "assistant.settings", f"user:{request.user.id}",
            persona=persona, tone=tone, language=language)

    return Response(payload(settings, role))