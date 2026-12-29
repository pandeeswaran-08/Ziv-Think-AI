from __future__ import annotations

from typing import Any

from app.nlp.preprocessing import preprocess_text
from app.nlp.query_understanding import understand_query

_EXPANSIONS: dict[str, list[str]] = {
    "rag": ["retrieval augmented generation"],
    "llm": ["large language model"],
    "nlp": ["natural language processing"],
    "ner": ["named entity recognition"],
    "bm25": ["keyword ranking"],
    "api": ["rest endpoint"],
    "summarize": ["summary", "key points"],
    "tamil": ["தமிழ்"],
}


def rewrite_query(
    query: str,
    history: list[dict[str, str]] | None = None,
    max_expansions: int = 3,
) -> dict[str, Any]:
    """Rewrite and expand a query for better retrieval without calling an LLM."""
    understanding = understand_query(query, history=history)
    cleaned = understanding["cleaned"]
    keywords: list[str] = list(understanding["keywords"])

    rewritten = cleaned

    # Follow-up resolution: pull topic keywords from the most recent user turn
    context_terms: list[str] = []
    if understanding["isFollowUp"] and history:
        prev_user = next(
            (m.get("content", "") for m in reversed(history) if m.get("role") == "user" and m.get("content", "").strip()),
            "",
        )
        if prev_user:
            prev_tokens = preprocess_text(prev_user, remove_stopwords=True, lemmatize=True)["tokens"]
            context_terms = [t for t in prev_tokens if t not in keywords][:4]
            if context_terms:
                rewritten = f"{cleaned} ({' '.join(context_terms)})"

    # Controlled synonym expansion
    expansions: list[str] = []
    low_tokens = set(cleaned.lower().split()) | set(keywords)
    for term, synonyms in _EXPANSIONS.items():
        if term in low_tokens:
            for syn in synonyms:
                if syn.lower() not in rewritten.lower() and len(expansions) < max_expansions:
                    expansions.append(syn)

    search_query = " ".join([rewritten, *expansions]).strip()

    return {
        "original": query,
        "rewritten": rewritten,
        "searchQuery": search_query,
        "keywords": keywords,
        "contextTermsAdded": context_terms,
        "expansionsAdded": expansions,
        "intent": understanding["intent"]["intent"],
        "language": understanding["language"]["language"],
        "isFollowUp": understanding["isFollowUp"],
        "isAmbiguous": understanding["isAmbiguous"],
    }
