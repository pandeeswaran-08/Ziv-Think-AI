from __future__ import annotations

from typing import Any

_DOMAIN_KEYWORDS: dict[str, tuple[str, ...]] = {
    "programming": ("python", "javascript", "typescript", "api", "fastapi", "react", "code", "bug", "error", "sql", "docker", "git", "function", "class"),
    "ai_ml": ("ai", "ml", "llm", "rag", "langchain", "langgraph", "embedding", "vector", "bm25", "faiss", "nlp", "transformer", "model", "prompt", "gemini", "groq"),
    "science": ("physics", "chemistry", "biology", "quantum", "energy", "space", "climate", "genetics", "cell"),
    "business": ("startup", "market", "revenue", "finance", "strategy", "product", "customer", "pricing", "budget"),
    "education": ("study", "exam", "notes", "syllabus", "university", "learn", "tutorial", "course", "assignment"),
    "general": (),
}


def classify_text(text: str) -> dict[str, Any]:
    """Classify domain topic and complexity using lightweight keyword scoring."""
    low = (text or "").lower()
    words = low.split()
    word_count = len(words)

    domain_scores: dict[str, int] = {}
    for domain, keywords in _DOMAIN_KEYWORDS.items():
        if not keywords:
            continue
        hits = sum(1 for kw in keywords if kw in low)
        if hits > 0:
            domain_scores[domain] = hits

    top_domain = max(domain_scores, key=lambda k: domain_scores[k]) if domain_scores else "general"

    if word_count <= 8:
        complexity = "simple"
    elif word_count <= 30:
        complexity = "moderate"
    else:
        complexity = "complex"

    return {
        "domain": top_domain,
        "complexity": complexity,
        "wordCount": word_count,
        "domainScores": domain_scores,
    }
