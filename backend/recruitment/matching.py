import requests
from django.conf import settings

from .models import MatchResult, ScoringConfig

STATUS_VALUE = {"present": 1.0, "partial": 0.5, "missing": 0.0}


class MatchError(Exception):
    pass


def build_criteria(offer):
    """Mêmes règles pour tous les candidats : les critères viennent de l'offre."""
    criteria = []

    def add(category, label, description):
        criteria.append({
            "id": len(criteria), "category": category,
            "label": label, "description": description,
        })

    for skill in offer.required_skills:
        add("required", skill, f"Compétence obligatoire : {skill}")
    for skill in offer.nice_to_have_skills:
        add("nice", skill, f"Compétence souhaitée : {skill}")

    exp = f"Stage, emploi ou projet concret en lien avec le poste « {offer.title} »."
    if offer.min_experience_months:
        exp += f" Durée minimale attendue : {offer.min_experience_months} mois."
    add("experience", "Expérience pratique", exp)

    add("education", "Formation pertinente",
        f"Formation en rapport avec le poste « {offer.title} ».")
    if offer.language_required:
        add("education", f"Langue : {offer.language_required}",
            f"Niveau en {offer.language_required}. Statut 'present' seulement si le CV indique "
            f"un niveau bon, courant ou avancé (ou équivalent). Un niveau intermédiaire ou "
            f"débutant est 'partial'. Aucune mention : 'missing'.")
    return criteria


def compute_score(results, weights=None):
    """Score calculé en code (pas par le LLM). Catégories vides : poids redistribués."""
    weights = weights or ScoringConfig.current().weights()
    by_category = {}
    for r in results:
        by_category.setdefault(r["category"], []).append(STATUS_VALUE[r["status"]])
    total_weight = sum(weights[c] for c in by_category)
    if total_weight == 0:
        return 0
    points = sum(weights[c] * (sum(v) / len(v)) for c, v in by_category.items())
    return round(100 * points / total_weight)


def build_summary(score, results, weights=None):
    weights = weights or ScoringConfig.current().weights()
    present = [r["criterion"] for r in results if r["status"] == "present"]
    partial = [r["criterion"] for r in results if r["status"] == "partial"]
    missing_required = [r["criterion"] for r in results
                        if r["category"] == "required" and r["status"] == "missing"]
    unverified = [r["criterion"] for r in results if not r.get("verified", True)]

    lines = [
        f"Score {score}/100. Grille : obligatoires {weights['required']} %, "
        f"souhaitées {weights['nice']} %, expérience et projets {weights['experience']} %, "
        f"formation et langue {weights['education']} %."
    ]
    if present:
        lines.append("Preuves concrètes : " + ", ".join(present) + ".")
    if partial:
        lines.append("Preuves partielles : " + ", ".join(partial) + ".")
    if missing_required:
        lines.append("Point à vérifier : aucune preuve trouvée pour la compétence "
                     "obligatoire " + ", ".join(missing_required) + ".")
    if unverified:
        lines.append("Citation non retrouvée dans le CV pour : " + ", ".join(unverified) + ".")
    lines.append("Aide à la décision : l'absence de mention ne prouve pas l'absence de "
                 "compétence. La décision finale revient au recruteur.")
    return "\n".join(lines)


def evaluate_application(application) -> MatchResult:
    cv = application.cv_version
    if cv.extraction_status != "done" or not cv.extracted_text:
        raise MatchError("Le CV n'a pas encore été analysé (extraction du texte).")

    criteria = build_criteria(application.offer)
    try:
        response = requests.post(
            f"{settings.AGENT_SERVICE_URL}/match/evaluate",
            json={
                "offer_title": application.offer.title,
                "cv_text": cv.extracted_text,
                "criteria": criteria,
            },
            headers={"X-Internal-Key": settings.INTERNAL_API_KEY},
            timeout=120,
        )
    except requests.RequestException as exc:
        raise MatchError(f"Service d'analyse indisponible : {str(exc)[:150]}")
    if response.status_code != 200:
        raise MatchError(f"Évaluation impossible ({response.status_code}) : {response.text[:200]}")

    judgements = {j["id"]: j for j in response.json()["results"]}
    results = []
    for c in criteria:
        j = judgements.get(c["id"], {})
        results.append({
            "criterion": c["label"],
            "category": c["category"],
            "status": j.get("status", "missing"),
            "evidence": j.get("evidence", ""),
            "verified": j.get("verified", True),
        })

    weights = ScoringConfig.current().weights()
    score = compute_score(results, weights)
    return MatchResult.objects.create(
        application=application, cv_version=cv, score=score,
        criteria=results, summary=build_summary(score, results, weights),
    )