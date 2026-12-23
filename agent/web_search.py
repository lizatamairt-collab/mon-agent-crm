import os

import httpx


def _clip(text: str | None, size: int) -> str:
    return " ".join((text or "").split())[:size]


def search_web(query: str, max_results: int = 3) -> list[dict]:
    """Retourne [{title, url, snippet}]. Tavily si une clé existe, sinon DuckDuckGo."""
    key = os.getenv("TAVILY_API_KEY", "")
    if key:
        response = httpx.post(
            "https://api.tavily.com/search",
            headers={"Authorization": f"Bearer {key}"},
            json={"query": query, "max_results": max_results, "search_depth": "basic"},
            timeout=30,
        )
        response.raise_for_status()
        return [
            {
                "title": _clip(item.get("title"), 120),
                "url": item.get("url", ""),
                "snippet": _clip(item.get("content"), 500),
            }
            for item in response.json().get("results", [])
        ]

    from ddgs import DDGS  # installé seulement pour l'option B

    with DDGS() as client:
        items = client.text(query, max_results=max_results)
    return [
        {
            "title": _clip(item.get("title"), 120),
            "url": item.get("href", ""),
            "snippet": _clip(item.get("body"), 500),
        }
        for item in items
    ]