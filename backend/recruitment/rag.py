import math
import re
import unicodedata
from collections import Counter

import requests
from django.conf import settings

from .models import Application, CVPassage

STOP = set("""
le la les un une des de du d l et ou en au aux avec pour par sur dans qui que quoi est sont a ont
ce cet cette ces il elle ils elles nous vous je tu on ne pas plus se sa son ses leur leurs mon ma
mes ton ta tes the of and to in for with is are an as at by from deja candidat candidats cv
profil profils quel quels quelle quelles ete ayant experience experiences
""".split())

RANK_CONSTANT = 60  # fusion de rangs (Reciprocal Rank Fusion)
RELEVANCE_ORDER = {"relevant": 0, "partial": 1, "unjudged": 2}


# ---------- Appels au service agent (qui détient les clés des modèles) ----------

def _post(path, payload, timeout=60):
    try:
        response = requests.post(
            f"{settings.AGENT_SERVICE_URL}{path}",
            json=payload,
            headers={"X-Internal-Key": settings.INTERNAL_API_KEY},
            timeout=timeout,
        )
    except requests.RequestException:
        return None
    return response.json() if response.status_code == 200 else None


# ---------- Découpage et texte ----------

BULLET = re.compile(r"^[-•*–▪]\s+")


def _split_long(body, size):
    """Coupe un texte trop long sur les mots, sans jamais couper un mot."""
    pieces, current = [], ""
    for word in body.split():
        if current and len(current) + len(word) + 1 > size:
            pieces.append(current)
            current = word
        else:
            current = f"{current} {word}".strip()
    if current:
        pieces.append(current)
    return pieces


def chunk_text(text, size=320, max_chunks=60):
    """Un passage par puce ou par paragraphe, préfixé par sa section (Formation, Projets...)."""
    items, section, current = [], "", ""

    def flush():
        nonlocal current
        if current.strip():
            items.append((section, current.strip()))
        current = ""

    for raw in text.splitlines():
        line = " ".join(raw.split())
        if not line:
            flush()
            continue
        # Ligne courte en majuscules : en-tête de section (FORMATION, EXPERIENCE...)
        if len(line) <= 30 and line.upper() == line and any(ch.isalpha() for ch in line):
            flush()
            section = line.title()
            continue
        if BULLET.match(line):
            flush()
            line = BULLET.sub("", line)
        current = f"{current} {line}".strip()  # une phrase qui passe à la ligne reste entière
    flush()

    chunks = []
    for sec, body in items:
        for piece in _split_long(body, size):
            chunks.append(f"{sec} : {piece}" if sec else piece)
    return chunks[:max_chunks]


def tokens(text):
    text = unicodedata.normalize("NFKD", text.lower())
    text = "".join(c for c in text if not unicodedata.combining(c))
    result = []
    for token in re.findall(r"[a-z0-9][a-z0-9+#.]*", text):
        token = token.rstrip(".")
        if len(token) > 4 and token.endswith("s"):
            token = token[:-1]  # pluriel simple
        if len(token) > 1 and token not in STOP:
            result.append(token)
    return result


# ---------- Similarité : BM25 (lexicale) et cosinus (vecteurs) ----------

def bm25(query_tokens, docs, k1=1.5, b=0.75):
    n = len(docs)
    avg = sum(len(d) for d in docs) / n or 1
    df = Counter()
    for doc in docs:
        df.update(set(doc))
    scores = []
    for doc in docs:
        tf, length, score = Counter(doc), len(doc), 0.0
        for term in set(query_tokens):
            if term in tf:
                idf = math.log(1 + (n - df[term] + 0.5) / (df[term] + 0.5))
                score += idf * tf[term] * (k1 + 1) / (tf[term] + k1 * (1 - b + b * length / avg))
        scores.append(score)
    return scores


def cosine(a, b):
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    return dot / (na * nb) if na and nb else 0.0


# ---------- Indexation ----------

def index_cv(cv):
    """Découpe le CV en passages et calcule leurs embeddings si le service en fournit."""
    # Minimisation des données : on ne garde que les passages de la version active
    CVPassage.objects.filter(cv_version__candidate=cv.candidate).exclude(cv_version=cv).delete()
    cv.passages.all().delete()
    chunks = chunk_text(cv.extracted_text)
    CVPassage.objects.bulk_create(
        [CVPassage(cv_version=cv, position=i, text=t) for i, t in enumerate(chunks)]
    )
    saved = list(cv.passages.all())
    for start in range(0, len(saved), 32):
        batch = saved[start : start + 32]
        data = _post("/rag/embed", {"texts": [p.text for p in batch], "kind": "document"})
        if not data or len(data["vectors"]) != len(batch):
            break  # embeddings non configurés ou indisponibles : recherche lexicale seule
        for passage, vector in zip(batch, data["vectors"]):
            passage.embedding = vector
            passage.embedding_model = data["model"]
        CVPassage.objects.bulk_update(batch, ["embedding", "embedding_model"])
    return len(saved)


# ---------- Recherche ----------

def retrieve(queries, offer_id=None, top_k=12):
    qs = CVPassage.objects.filter(
        cv_version__is_active=True, cv_version__extraction_status="done"
    ).select_related("cv_version__candidate")
    if offer_id:
        qs = qs.filter(cv_version__candidate__applications__offer_id=offer_id).distinct()
    passages = list(qs)
    if not passages:
        return [], "aucune"

    docs = [tokens(p.text) for p in passages]
    lexical = [0.0] * len(passages)
    for query in queries:
        query_tokens = tokens(query)
        if not query_tokens:
            continue
        scores = bm25(query_tokens, docs)
        top = max(scores)
        if top > 0:
            lexical = [max(old, s / top) for old, s in zip(lexical, scores)]

    vector = [None] * len(passages)
    if any(p.embedding for p in passages):
        data = _post("/rag/embed", {"texts": queries[:4], "kind": "query"})
        if data:
            for i, p in enumerate(passages):
                if p.embedding and p.embedding_model == data["model"]:
                    vector[i] = max(cosine(qv, p.embedding) for qv in data["vectors"])
    has_vectors = any(v is not None for v in vector)

    def ranks(values):
        order = sorted((i for i, v in enumerate(values) if v is not None), key=lambda i: -values[i])
        return {i: rank for rank, i in enumerate(order, start=1)}

    rank_lex = ranks(lexical)
    rank_vec = ranks(vector) if has_vectors else {}

    hits = []
    for i, p in enumerate(passages):
        if not has_vectors and lexical[i] <= 0:
            continue  # sans vecteurs, un passage sans mot commun n'est pas un candidat
        fused = 1 / (RANK_CONSTANT + rank_lex[i])
        if i in rank_vec:
            fused += 1 / (RANK_CONSTANT + rank_vec[i])
        similarity = vector[i] if vector[i] is not None else lexical[i]
        hits.append({
            "id": p.id,
            "candidate_id": p.cv_version.candidate_id,
            "candidate_name": p.cv_version.candidate.full_name,
            "text": p.text,
            "similarity": round(similarity, 2),
            "fused": fused,
        })
    hits.sort(key=lambda h: -h["fused"])
    return hits[:top_k], ("hybride" if has_vectors else "lexicale")


def judge(question, hits):
    if not hits:
        return {}
    data = _post(
        "/rag/judge",
        {"question": question, "passages": [{"id": h["id"], "text": h["text"]} for h in hits]},
        timeout=120,
    )
    return {r["id"]: r for r in data["results"]} if data else {}


def expand(question):
    data = _post("/rag/expand", {"question": question}, timeout=60)
    return data["queries"] if data else []


def run_search(question, offer_id=None):
    """Recherche agentique : similarité, jugement de pertinence, reformulation si insuffisant."""
    queries, rounds, hits, verdicts, method = [question], [], [], {}, "aucune"

    for attempt in range(2):
        hits, method = retrieve(queries, offer_id)
        verdicts = judge(question, hits)
        relevant = sum(1 for h in hits if verdicts.get(h["id"], {}).get("relevance") == "relevant")
        rounds.append({"queries": queries, "found": len(hits), "relevant": relevant})
        if relevant or attempt == 1 or (hits and not verdicts):
            break  # trouvé, ou deuxième essai déjà fait, ou jugement indisponible
        extra = expand(question)
        if not extra:
            break
        queries = [question] + extra

    judged = bool(verdicts) or not hits
    grouped = {}
    for hit in hits:
        verdict = verdicts.get(hit["id"], {})
        relevance = verdict.get("relevance", "unjudged")
        if relevance == "irrelevant":
            continue  # similaire mais sans preuve : écarté
        entry = grouped.setdefault(hit["candidate_id"], {
            "candidate_id": hit["candidate_id"], "name": hit["candidate_name"],
            "relevance": relevance, "passages": [],
        })
        if RELEVANCE_ORDER[relevance] < RELEVANCE_ORDER[entry["relevance"]]:
            entry["relevance"] = relevance
        entry["passages"].append({
            "text": hit["text"], "similarity": hit["similarity"],
            "relevance": relevance, "reason": verdict.get("reason", ""),
        })

    candidates = sorted(grouped.values(), key=lambda c: RELEVANCE_ORDER[c["relevance"]])
    for candidate in candidates:
        candidate["applications"] = [
            {"application_id": a.id, "offer": a.offer.title}
            for a in Application.objects.filter(candidate_id=candidate["candidate_id"]).select_related("offer")
        ]

    return {
        "question": question,
        "method": method,
        "judged": judged,
        "warning": "" if judged else "Le jugement de pertinence est indisponible : résultats non vérifiés.",
        "insufficient": not any(c["relevance"] == "relevant" for c in candidates),
        "rounds": rounds,
        "candidates": candidates,
    }