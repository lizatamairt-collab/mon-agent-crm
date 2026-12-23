import requests
from django.conf import settings


class QuestionError(Exception):
    pass


def generate_questions(application, counts):
    cv = application.cv_version
    if cv.extraction_status != "done" or not cv.extracted_text:
        raise QuestionError("Le CV n'a pas encore été analysé (extraction du texte).")

    offer = application.offer
    last = application.matches.order_by("-created_at").first()
    # Critères non prouvés lors de la dernière évaluation : à approfondir en entretien
    gaps = [
        c["criterion"]
        for c in (last.criteria if last else [])
        if c.get("status") != "present"
    ]

    try:
        response = requests.post(
            f"{settings.AGENT_SERVICE_URL}/interview/questions",
            json={
                "offer_title": offer.title,
                "offer_description": offer.description,
                "required_skills": offer.required_skills,
                "nice_skills": offer.nice_to_have_skills,
                "gaps": gaps,
                "cv_text": cv.extracted_text,
                **counts,
            },
            headers={"X-Internal-Key": settings.INTERNAL_API_KEY},
            timeout=120,
        )
    except requests.RequestException as exc:
        raise QuestionError(f"Service d'analyse indisponible : {str(exc)[:150]}")
    if response.status_code != 200:
        raise QuestionError(
            f"Génération impossible ({response.status_code}) : {response.text[:200]}"
        )
    return response.json()