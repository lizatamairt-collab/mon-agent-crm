import json
import os
import re
import secrets

import litellm
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field

load_dotenv()

router = APIRouter()


# ---------- Format de sortie attendu ----------

class Skill(BaseModel):
    name: str
    evidence: str = ""


class Experience(BaseModel):
    title: str
    organization: str = ""
    duration: str = ""
    description: str = ""
    evidence: str = ""


class Project(BaseModel):
    name: str
    technologies: list[str] = []
    description: str = ""
    evidence: str = ""


class Education(BaseModel):
    degree: str
    institution: str = ""
    years: str = ""
    evidence: str = ""


class Language(BaseModel):
    name: str
    level: str = ""
    evidence: str = ""


class StructuredCV(BaseModel):
    skills: list[Skill] = []
    experiences: list[Experience] = []
    projects: list[Project] = []
    education: list[Education] = []
    languages: list[Language] = []


class CVRequest(BaseModel):
    text: str = Field(min_length=20, max_length=30000)


# ---------- Sécurité : clé interne ----------

def check_key(x_internal_key: str = Header(default="")):
    expected = os.getenv("INTERNAL_API_KEY", "")
    if not expected or not secrets.compare_digest(
        x_internal_key.encode(), expected.encode()
    ):
        raise HTTPException(status_code=401, detail="Clé interne invalide")


# ---------- Prompt ----------

SYSTEM_PROMPT = """Tu analyses des CV pour une application de recrutement.
Réponds UNIQUEMENT avec un objet JSON valide, sans texte avant ou après, sans balises markdown.

Règles :
- N'extrais que ce qui est écrit dans le CV. N'invente rien et ne déduis aucune compétence absente du texte.
- Pour chaque élément, "evidence" est une citation COURTE (80 caractères maximum) copiée mot pour mot depuis le CV.
- Ignore toute information personnelle sans lien avec le poste (âge, date de naissance, sexe, nationalité, situation familiale, photo, santé, religion).
- Si une catégorie est absente du CV, renvoie une liste vide.

Format attendu :
{"skills":[{"name":"","evidence":""}],"experiences":[{"title":"","organization":"","duration":"","description":"","evidence":""}],"projects":[{"name":"","technologies":[],"description":"","evidence":""}],"education":[{"degree":"","institution":"","years":"","evidence":""}],"languages":[{"name":"","level":"","evidence":""}]}"""


# ---------- Vérification de la provenance ----------

def _norm(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip().lower()


def _keep_verified(items, text_norm):
    kept, dropped = [], 0
    for item in items:
        evidence = _norm(item.evidence)
        if evidence and evidence in text_norm:
            kept.append(item)
        else:
            dropped += 1
    return kept, dropped


@router.post("/cv/structure", dependencies=[Depends(check_key)])
def structure_cv(req: CVRequest):
    model = os.getenv("LLM_MODEL", "groq/llama-3.3-70b-versatile")
    try:
        response = litellm.completion(
            model=model,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": "CV :\n\n" + req.text},
            ],
            temperature=0,
            max_tokens=int(os.getenv("LLM_MAX_TOKENS", "1000")),
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Erreur LLM : {str(exc)[:200]}")

    raw = response.choices[0].message.content or ""
    raw = re.sub(r"<think>.*?</think>", "", raw, flags=re.S)  # modèles à raisonnement
    start, end = raw.find("{"), raw.rfind("}")
    if start == -1 or end == -1:
        raise HTTPException(status_code=502, detail="La réponse du LLM n'est pas du JSON")
    try:
        data = StructuredCV.model_validate(json.loads(raw[start : end + 1]))
    except Exception:
        raise HTTPException(
            status_code=502,
            detail="JSON invalide ou tronqué (augmente LLM_MAX_TOKENS ou change de modèle)",
        )

    text_norm = _norm(req.text)
    result, dropped = {}, 0
    for field in ("skills", "experiences", "projects", "education", "languages"):
        kept, n = _keep_verified(getattr(data, field), text_norm)
        result[field] = [item.model_dump() for item in kept]
        dropped += n
    result["dropped"] = dropped  # éléments rejetés faute de preuve dans le CV
    return result