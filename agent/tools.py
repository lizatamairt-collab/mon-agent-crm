import json
import os

import httpx
from dotenv import load_dotenv
from langchain_core.tools import tool

from security import current_token

load_dotenv()

DJANGO_API = os.getenv("DJANGO_API_URL", "http://127.0.0.1:8001").rstrip("/") + "/api"


def _call(method: str, path: str, **kwargs):
    token = current_token.get()
    if not token:
        return None, "Non authentifié : aucune session utilisateur transmise."
    try:
        r = httpx.request(
            method, f"{DJANGO_API}/{path}",
            headers={"Authorization": f"Bearer {token}"}, timeout=120, **kwargs,
        )
    except httpx.HTTPError as exc:
        return None, f"Service Django indisponible : {str(exc)[:100]}"
    if r.status_code == 401:
        return None, "Session expirée : l'utilisateur doit se reconnecter."
    if r.status_code == 403:
        return None, "Refusé par Django : droits insuffisants pour cette action."
    if r.status_code == 404:
        return None, "Introuvable ou hors du périmètre de l'utilisateur."
    if r.status_code >= 400:
        return None, f"Erreur {r.status_code} : {r.text[:250]}"
    return (r.json() if r.content else {}), ""


def _text(data, limit: int = 3500) -> str:
    return json.dumps(data, ensure_ascii=False)[:limit]


def _propose(action_type: str, application_id: int, **data) -> str:
    result, err = _call("POST", "pending-actions/",
                        json={"application": application_id, "action_type": action_type, **data})
    if err:
        return err
    return (f"Proposition n°{result['id']} enregistrée : {result['summary']} "
            "STATUT : EN ATTENTE. RIEN n'a été modifié. Le recruteur doit cliquer sur "
            "« Confirmer » dans le panneau « Validations » affiché en bas de l'écran.")


# ---------- Outils du recruteur et de l'administrateur ----------

@tool
def list_offers() -> str:
    """Liste les offres d'emploi (id, titre, statut)."""
    data, err = _call("GET", "offers/")
    if err:
        return err
    return _text([{"id": o["id"], "title": o["title"], "status": o["status"]} for o in data])


@tool
def search_candidates(query: str, offer_id: int | None = None) -> str:
    """Cherche des mots-clés (ex. « Django », « Docker stage ») dans les CV actifs et retourne les
    candidats avec l'extrait du CV qui justifie le résultat. Si rien n'est trouvé, reformule avec
    d'autres mots-clés (synonymes, technologie voisine) et relance la recherche."""
    params = {"q": query}
    if offer_id:
        params["offer"] = offer_id
    data, err = _call("GET", "search/candidates/", params=params)
    if err:
        return err
    return _text(data) if data else "Aucun CV ne contient ces mots-clés."


@tool
def get_ranking(offer_id: int) -> str:
    """Classement des candidats d'une offre : rang, nom, score /100, statut, application_id."""
    data, err = _call("GET", "applications/ranking/", params={"offer": offer_id})
    if err:
        return err
    return _text([
        {"rank": i, "application_id": r["application_id"], "candidate": r["candidate_name"],
         "score": r["score"], "status": r["status"]}
        for i, r in enumerate(data, start=1)
    ])


@tool
def get_application(application_id: int) -> str:
    """Détail d'une candidature : compétences, expériences, projets, langues, score et critères avec preuves."""
    data, err = _call("GET", f"overview/applications/{application_id}/")
    return err or _text(data)


@tool
def score_application(application_id: int) -> str:
    """Compare le CV de la candidature à l'offre, enregistre l'évaluation et retourne le score et les critères."""
    data, err = _call("POST", f"applications/{application_id}/evaluate/")
    if err:
        return err
    return _text({
        "score": data["score"],
        "criteria": [{"criterion": c["criterion"], "status": c["status"], "evidence": c.get("evidence", "")}
                     for c in data["criteria"]],
    })


@tool
def generate_interview_questions(application_id: int, n_technical: int = 3,
                                 n_experience: int = 3, n_scenario: int = 2) -> str:
    """Prépare des questions d'entretien POUR LE RECRUTEUR (jamais posées au candidat), à partir de
    l'offre, du CV et d'une recherche web. Maximum 5 questions par type."""
    data, err = _call("POST", f"applications/{application_id}/generate-questions/",
                      json={"n_technical": n_technical, "n_experience": n_experience,
                            "n_scenario": n_scenario})
    if err:
        return err
    return _text({
        "web_warning": data.get("web_error", ""),
        "questions": [
            {"type": q["type"], "question": q["question"], "expected_points": q["expected_points"],
             "cv_evidence": q["cv_evidence"], "source_url": q.get("source_url", "")}
            for q in data["questions"]
        ],
    }, limit=6000)


@tool
def propose_status_change(application_id: int, new_status: str, reason: str = "") -> str:
    """PROPOSE de changer le statut d'une candidature (received, under_review, shortlisted, accepted).
    N'exécute rien : le recruteur doit confirmer."""
    return _propose("change_status", application_id, new_status=new_status, reason=reason)


@tool
def propose_interview(application_id: int, scheduled_at: str, reason: str = "") -> str:
    """PROPOSE de planifier un entretien. scheduled_at au format AAAA-MM-JJTHH:MM (heure locale, dans le
    futur). N'exécute rien : le recruteur doit confirmer."""
    return _propose("schedule_interview", application_id, scheduled_at=scheduled_at, reason=reason)


@tool
def propose_rejection(application_id: int, reason: str = "") -> str:
    """PROPOSE de refuser une candidature. N'exécute rien : le recruteur doit confirmer."""
    return _propose("reject", application_id, reason=reason)


# ---------- Outils du candidat (ses propres données uniquement) ----------

@tool
def get_my_applications() -> str:
    """Liste mes candidatures et leur statut."""
    data, err = _call("GET", "applications/")
    if err:
        return err
    return _text([{"offer": a["offer_title"], "status": a["status"], "cv_version": a["cv_version"]}
                  for a in data])


@tool
def get_my_cv_status() -> str:
    """Résumé de mes versions de CV : version, active ou non, état de l'analyse et compétences extraites."""
    data, err = _call("GET", "cv-versions/")
    if err:
        return err
    return _text([
        {"version": c["version"], "active": c["is_active"], "analysis": c["extraction_status"],
         "skills": [s.get("name") for s in (c.get("extracted_data") or {}).get("skills", [])]}
        for c in data
    ])


# ---------- Mémoire persistante (Django, séparée par utilisateur) ----------

def fetch_memories() -> list[dict]:
    data, err = _call("GET", "memories/")
    if err or not isinstance(data, list):
        return []
    return [{"id": m["id"], "content": m["content"]} for m in data][:20]


@tool
def save_memory(content: str) -> str:
    """Mémorise UNE préférence DURABLE du recruteur, en une phrase courte (critères prioritaires,
    niveau junior ou senior visé, ton des e-mails). Jamais de données sur un candidat."""
    data, err = _call("POST", "memories/", json={"content": content})
    if err:
        return err
    return (f"Préférence mémorisée (n°{data['id']}). Le recruteur peut la modifier ou la "
            "supprimer dans la page Memory.")


@tool
def delete_memory(memory_id: int) -> str:
    """Supprime une préférence mémorisée (utilise le numéro indiqué dans la liste des préférences)."""
    _, err = _call("DELETE", f"memories/{memory_id}/")
    return err or "Préférence supprimée."


RECRUITER_TOOLS = [
    list_offers, search_candidates, get_ranking, get_application, score_application,
    generate_interview_questions, propose_status_change, propose_interview, propose_rejection,
    save_memory, delete_memory,
]


CANDIDATE_TOOLS = [get_my_applications, get_my_cv_status]
TOOLS_BY_ROLE = {"recruiter": RECRUITER_TOOLS, "admin": RECRUITER_TOOLS, "candidate": CANDIDATE_TOOLS}
ALL_TOOLS = RECRUITER_TOOLS + CANDIDATE_TOOLS