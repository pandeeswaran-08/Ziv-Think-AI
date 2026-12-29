from __future__ import annotations

from collections import Counter
from typing import Any

from app.nlp.preprocessing import preprocess_text, segment_sentences


def extractive_summarize(text: str, max_sentences: int = 3) -> dict[str, Any]:
    """Lightweight extractive summarizer using normalized word frequency + position bias (EN + TA)."""
    sentences = segment_sentences(text)
    if not sentences:
        return {"summary": "", "selectedSentences": [], "originalSentenceCount": 0, "compressionRatio": 1.0, "method": "extractive-frequency"}

    limit = max(1, min(10, max_sentences))
    if len(sentences) <= limit:
        return {
            "summary": " ".join(sentences),
            "selectedSentences": sentences,
            "originalSentenceCount": len(sentences),
            "compressionRatio": 1.0,
            "method": "extractive-frequency",
        }

    # Global term frequency (stopword-filtered, lemmatized)
    all_tokens = preprocess_text(text, remove_stopwords=True, lemmatize=True)["tokens"]
    freq = Counter(all_tokens)
    max_freq = max(freq.values()) if freq else 1
    weights = {tok: count / max_freq for tok, count in freq.items()}

    scored: list[tuple[int, float, str]] = []
    for idx, sent in enumerate(sentences):
        tokens = preprocess_text(sent, remove_stopwords=True, lemmatize=True)["tokens"]
        if not tokens:
            continue
        score = sum(weights.get(t, 0.0) for t in tokens) / (len(tokens) ** 0.7)
        # Slight lead-sentence bias (important for articles/docs)
        if idx == 0:
            score *= 1.15
        elif idx == 1:
            score *= 1.05
        scored.append((idx, score, sent))

    top = sorted(scored, key=lambda item: item[1], reverse=True)[:limit]
    # Restore original reading order
    top.sort(key=lambda item: item[0])
    selected = [item[2] for item in top]
    summary = " ".join(selected)
    orig_len = max(1, len(text.strip()))
    ratio = round(len(summary) / orig_len, 2)

    return {
        "summary": summary,
        "selectedSentences": selected,
        "originalSentenceCount": len(sentences),
        "compressionRatio": ratio,
        "method": "extractive-frequency",
    }


def summarize_documents(documents: list[dict[str, str]], max_sentences: int = 4) -> dict[str, Any]:
    """Multi-document extractive summary preserving source titles."""
    combined_parts: list[str] = []
    titles: list[str] = []
    for doc in documents:
        title = (doc.get("title") or "Document").strip()
        content = (doc.get("text") or "").strip()
        if content:
            titles.append(title)
            combined_parts.append(content)
    res = extractive_summarize("\n\n".join(combined_parts), max_sentences=max_sentences)
    res["sources"] = titles
    return res
