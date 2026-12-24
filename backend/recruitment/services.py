import requests
from django.conf import settings
from pypdf import PdfReader

from .models import CVVersion


def extract_pdf_text(cv: CVVersion) -> str:
    with cv.file.open("rb") as f:
        reader = PdfReader(f)
        pages = [(page.extract_text() or "") for page in reader.pages]
    return "\n".join(pages).strip()


def process_cv(cv: CVVersion) -> CVVersion:
    """Extrait le texte du PDF, le fait structurer par le service agent, l'indexe, enregistre."""
    # 1. Texte du PDF
    try:
        text = extract_pdf_text(cv)
    except Exception as exc:
        return _fail(cv, f"PDF illisible : {str(exc)[:150]}")
    if len(text) < 50:
        return _fail(cv, "Aucun texte extractible (PDF scanné ? un OCR serait nécessaire).")
    cv.extracted_text = text

    # 2. Structuration par le service agent (qui n'écrit pas dans la base)
    try:
        response = requests.post(
            f"{settings.AGENT_SERVICE_URL}/cv/structure",
            json={"text": text},
            headers={"X-Internal-Key": settings.INTERNAL_API_KEY},
            timeout=120,
        )
        response.raise_for_status()
        cv.extracted_data = response.json()
        cv.extraction_status = CVVersion.Extraction.DONE
    except Exception as exc:
        return _fail(cv, f"Analyse impossible : {str(exc)[:200]}")

    cv.save()

    # 3. Indexation pour la recherche (un échec n'invalide pas l'analyse)
    try:
        from .rag import index_cv

        index_cv(cv)
    except Exception as exc:
        print(f"[rag] indexation impossible pour le CV {cv.id} : {str(exc)[:100]}", flush=True)
    return cv


def _fail(cv: CVVersion, message: str) -> CVVersion:
    cv.extraction_status = CVVersion.Extraction.FAILED
    cv.extracted_data = {"error": message}
    cv.save()
    return cv