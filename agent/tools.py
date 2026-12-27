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
def search_candidates(question: str, offer_id: int | None = None) -> str:
    """Cherche dans les CV actifs les passages qui répondent à une question (ex. « Qui a déjà travaillé
    avec Django ? »). La recherche combine similarité et jugement de pertinence, et reformule seule la
    question si aucune preuve concrète n'est trouvée. Retourne les candidats avec l'extrait du CV et la
    raison de pertinence. Si insufficient vaut true, aucune preuve concrète n'a été trouvée."""
    body: dict = {"question": question}
    if offer_id:
        body["offer"] = offer_id
    data, err = _call("POST", "rag/search/", json=body)
    if err:
        return err
    return _text({
        "insufficient": data["insufficient"],
        "method": data["method"],
        "warning": data.get("warning", ""),
        "queries_tried": [r["queries"] for r in data["rounds"]],
        "candidates": [
            {
                "candidate": c["name"],
                "relevance": c["relevance"],
                "applications": c["applications"],
                "evidence": [
                    {"extract": p["text"][:220], "similarity": p["similarity"], "why": p["reason"]}
                    for p in c["passages"][:2]
                ],
            }
            for c in data["candidates"][:6]
        ],
    }, limit=4500)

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
def propose_rejection(application_id: int, reason: str = "", email_body: str = "") -> str:
    """PROPOSE de refuser une candidature. N'exécute rien : le recruteur doit confirmer.
    email_body : brouillon d'e-mail de refus pour le candidat (60 à 120 mots, poli et respectueux),
    sans score, sans comparaison avec d'autres candidats et sans motif personnel. Le recruteur pourra
    le relire et le modifier avant l'envoi. Laisse vide si aucun e-mail n'est souhaité."""
    return _propose("reject", application_id, reason=reason, email_body=email_body)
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

def _clean_list(values, limit: int = 30, size: int = 60) -> list[str]:
    cleaned: list[str] = []
    for value in values or []:
        value = " ".join(str(value).split())[:size]
        if value and value.lower() not in [c.lower() for c in cleaned]:
            cleaned.append(value)
    return cleaned[:limit]


@tool
def update_my_profile(add_skills: list[str] | None = None, remove_skills: list[str] | None = None,
                      education: str | None = None) -> str:
    """Met à jour MON profil de candidat : ajoute ou retire des compétences, ou remplace la formation.
    Ne concerne que le profil du candidat connecté. Le fichier PDF du CV se dépose sur la page « Profile »."""
    profiles, err = _call("GET", "profiles/")
    if err:
        return err
    if not profiles:
        return "Aucun profil trouvé."
    profile = profiles[0]
    remove = {s.lower() for s in _clean_list(remove_skills)}
    skills = [s for s in profile.get("skills", []) if str(s).lower() not in remove]
    for skill in _clean_list(add_skills):
        if skill.lower() not in [str(s).lower() for s in skills]:
            skills.append(skill)
    body: dict = {"skills": skills[:50]}
    if education is not None:
        body["education"] = education.strip()[:500]
    data, err = _call("PATCH", f"profiles/{profile['id']}/", json=body)
    if err:
        return err
    return _text({"updated": True, "skills": data["skills"], "education": data["education"]})


@tool
def refresh_profile_from_cv() -> str:
    """Met à jour MON profil à partir de l'analyse de mon CV actif (compétences, expériences, projets,
    formation, langues)."""
    cvs, err = _call("GET", "cv-versions/")
    if err:
        return err
    active = next((c for c in cvs if c.get("is_active")), None)
    if not active:
        return "Aucun CV déposé : le dépôt se fait sur la page « Profile »."
    if active["extraction_status"] != "done":
        return "L'analyse du CV actif n'est pas terminée ou a échoué : relance-la depuis la page « Profile »."
    _, err = _call("POST", f"cv-versions/{active['id']}/apply-to-profile/")
    return err or f"Profil mis à jour à partir de la version {active['version']} de ton CV."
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


def fetch_assistant_settings() -> dict:
    data, err = _call("GET", "assistant-settings/")
    return data if isinstance(data, dict) and not err else {}

RECRUITER_TOOLS = [
    list_offers, search_candidates, get_ranking, get_application, score_application,
    generate_interview_questions, propose_status_change, propose_interview, propose_rejection,
    save_memory, delete_memory,
]


CANDIDATE_TOOLS = [get_my_applications, get_my_cv_status, update_my_profile, refresh_profile_from_cv]
TOOLS_BY_ROLE = {"recruiter": RECRUITER_TOOLS, "admin": RECRUITER_TOOLS, "candidate": CANDIDATE_TOOLS}
ALL_TOOLS = RECRUITER_TOOLS + CANDIDATE_TOOLS