import json
import os
import re
from typing import Literal

import litellm
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from cv_extraction import check_key

load_dotenv()

router = APIRouter()


class CriterionIn(BaseModel):
    id: int
    category: str
    label: str
    description: str = ""


class MatchRequest(BaseModel):
    offer_title: str = Field(max_length=200)
    cv_text: str = Field(min_length=20, max_length=30000)
    criteria: list[CriterionIn] = Field(min_length=1, max_length=30)


class Judgement(BaseModel):
    id: int
    status: Literal["present", "partial", "missing"]
    evidence: str = ""


class Judgements(BaseModel):
    results: list[Judgement]


SYSTEM_PROMPT = """Tu évalues un CV par rapport aux critères d'une offre d'emploi.
Réponds UNIQUEMENT avec un objet JSON valide, sans texte avant ou après, sans balises markdown.

Pour chaque critère, choisis un statut :
- "present" : le CV montre une PRATIQUE CONCRÈTE liée au critère (stage, emploi, projet réalisé, mission).
- "partial" : simple mention (liste de compétences, cours suivis), OU preuve proche mais pas exactement ce qui est demandé, OU niveau inférieur à ce qui est demandé.
- "missing" : aucune trace dans le CV.

Règles :
- "evidence" est une citation COURTE (80 caractères maximum) copiée mot pour mot depuis le CV. Laisse-la vide si le statut est "missing".
- N'invente rien. Un mot proche ne suffit pas : "gestion de projet" ne prouve pas "gestion de bases de données".
- Ne tiens compte d'aucune caractéristique personnelle (âge, sexe, origine, situation familiale, photo, santé, religion).

Format :
{"results":[{"id":0,"status":"present","evidence":"..."}]}"""


def _norm(s: str) -> str:
    s = s.replace("’", "'").replace("–", "-").replace("—", "-")
    s = s.replace("…", "").replace("...", "")
    return re.sub(r"\s+", " ", s).strip().lower()


@router.post("/match/evaluate", dependencies=[Depends(check_key)])
def evaluate(req: MatchRequest):
    model = os.getenv("LLM_MODEL", "groq/llama-3.3-70b-versatile")
    criteria_text = "\n".join(
        f"{c.id}. {c.label} : {c.description}" for c in req.criteria
    )
    user_message = (
        f"Poste : {req.offer_title}\n\nCritères :\n{criteria_text}\n\nCV :\n{req.cv_text}"
    )

    try:
        response = litellm.completion(
            model=model,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user_message},
            ],
            temperature=0,
            max_tokens=int(os.getenv("LLM_MAX_TOKENS", "1000")),
            num_retries=2,  # réessaie en cas de limite de débit
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Erreur LLM : {str(exc)[:200]}")

    raw = response.choices[0].message.content or ""
    raw = re.sub(r"<think>.*?</think>", "", raw, flags=re.S)  # modèles à raisonnement
    start, end = raw.find("{"), raw.rfind("}")
    if start == -1 or end == -1:
        raise HTTPException(status_code=502, detail="La réponse du LLM n'est pas du JSON")
    try:
        payload = json.loads(raw[start : end + 1])
        for item in payload.get("results", []):
            item["status"] = str(item.get("status", "missing")).strip().lower()
        parsed = Judgements.model_validate(payload)
    except Exception:
        raise HTTPException(
            status_code=502,
            detail="JSON invalide ou tronqué (change de modèle ou ajuste LLM_MAX_TOKENS)",
        )

    valid_ids = {c.id for c in req.criteria}
    text_norm = _norm(req.cv_text)
    by_id = {}
    for j in parsed.results:
        if j.id not in valid_ids:
            continue
        status, evidence, verified = j.status, j.evidence.strip(), True
        if status != "missing":
            if evidence and _norm(evidence) in text_norm:
                pass  # citation retrouvée dans le CV
            else:
                status, evidence, verified = "missing", "", False  # preuve non vérifiable
        by_id[j.id] = {"id": j.id, "status": status, "evidence": evidence, "verified": verified}

    results = [
        by_id.get(c.id, {"id": c.id, "status": "missing", "evidence": "", "verified": True})
        for c in req.criteria
    ]
    return {"results": results}