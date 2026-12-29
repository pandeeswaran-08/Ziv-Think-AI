from __future__ import annotations

import re
from typing import Any

from langchain_core.documents import Document


def _fingerprint(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").lower()).strip()[:220]


def rerank_documents(
    query: str,
    candidates: list[tuple[Document, float]],
    top_k: int = 4,
    dedupe: bool = True,
) -> list[tuple[Document, float]]:
    """Lightweight CPU-only reranker (title boost, phrase match, exact overlap, dedupe)."""
    if not candidates or top_k <= 0:
        return []

    q_low = (query or "").strip().lower()
    q_terms = [t for t in re.findall(r"[\w\u0B80-\u0BFF]+", q_low) if len(t) >= 2]
    q_term_set = set(q_terms)

    scored: list[tuple[Document, float]] = []
    for doc, base_score in candidates:
        title_low = str(doc.metadata.get("title", "")).lower()
        body_low = doc.page_content.lower()

        boost = 0.0
        # Exact title relevance boost
        if title_low and title_low in q_low:
            boost += 0.12
        elif title_low and q_term_set:
            title_hits = sum(1 for t in q_term_set if t in title_low)
            boost += min(0.08, title_hits * 0.025)

        # Phrase match boost
        if len(q_low) >= 6 and q_low in body_low:
            boost += 0.10

        # Term coverage ratio boost
        if q_term_set:
            matched = sum(1 for t in q_term_set if t in body_low)
            boost += (matched / len(q_term_set)) * 0.08

        # Dual-source agreement boost (matched by both Vector DB & BM25/TF-IDF)
        channels: list[str] = list(doc.metadata.get("channels") or [])
        if len(channels) >= 2:
            boost += 0.06

        final_score = round(float(base_score) + boost, 4)
        scored.append((doc, final_score))

    scored.sort(key=lambda item: item[1], reverse=True)

    if not dedupe:
        return scored[:top_k]

    out: list[tuple[Document, float]] = []
    seen: set[str] = set()
    for doc, score in scored:
        fp = _fingerprint(doc.page_content)
        if fp in seen:
            continue
        seen.add(fp)
        out.append((doc, score))
        if len(out) >= top_k:
            break
    return out
