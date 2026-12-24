from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from .audit import log
from .permissions import IsRecruiterOrAdmin
from .rag import run_search


@api_view(["POST"])
@permission_classes([IsRecruiterOrAdmin])
def rag_search(request):
    question = " ".join(str(request.data.get("question", "")).split())
    if not 3 <= len(question) <= 300:
        raise ValidationError("La question doit faire entre 3 et 300 caractères.")
    offer = request.data.get("offer")
    try:
        offer_id = int(offer) if offer not in (None, "", 0) else None
    except (TypeError, ValueError):
        raise ValidationError("Offre invalide.")
    result = run_search(question, offer_id)
    log(request.user, "rag.search", "cv-index", question=question[:100],
        candidates=len(result["candidates"]))
    return Response(result)