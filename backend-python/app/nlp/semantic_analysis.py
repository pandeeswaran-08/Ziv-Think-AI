from __future__ import annotations

import math
from collections import Counter
from typing import Any

from app.nlp.preprocessing import preprocess_text


def _token_vector(text: str) -> Counter[str]:
    tokens = preprocess_text(text, remove_stopwords=True, lemmatize=True)["tokens"]
    return Counter(tokens)


def cosine_similarity(text_a: str, text_b: str) -> float:
    """Compute lightweight token-frequency cosine similarity (zero heavy transformer RAM)."""
    vec_a = _token_vector(text_a)
    vec_b = _token_vector(text_b)
    if not vec_a or not vec_b:
        return 0.0
    common = set(vec_a) & set(vec_b)
    dot = sum(vec_a[t] * vec_b[t] for t in common)
    norm_a = math.sqrt(sum(v * v for v in vec_a.values()))
    norm_b = math.sqrt(sum(v * v for v in vec_b.values()))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return round(dot / (norm_a * norm_b), 4)


def tfidf_cosine_scores(query: str, documents: list[str]) -> list[float]:
    """Compute TF-IDF cosine similarity scores between a query and a list of chunks."""
    if not documents:
        return []
    q_tokens = preprocess_text(query, remove_stopwords=True, lemmatize=True)["tokens"]
    if not q_tokens:
        return [0.0] * len(documents)

    doc_counters = [_token_vector(doc) for doc in documents]
    n_docs = len(doc_counters)

    # Document frequency across corpus + query
    df: Counter[str] = Counter()
    for cnt in doc_counters:
        for term in cnt:
            df[term] += 1

    def idf(term: str) -> float:
        return math.log((1 + n_docs) / (1 + df.get(term, 0))) + 1.0

    q_cnt = Counter(q_tokens)
    q_vec = {t: (1.0 + math.log(c)) * idf(t) for t, c in q_cnt.items()}
    q_norm = math.sqrt(sum(v * v for v in q_vec.values()))
    if q_norm == 0.0:
        return [0.0] * n_docs

    scores: list[float] = []
    for cnt in doc_counters:
        if not cnt:
            scores.append(0.0)
            continue
        dot = 0.0
        d_sq = 0.0
        for t, c in cnt.items():
            w = (1.0 + math.log(c)) * idf(t)
            d_sq += w * w
            if t in q_vec:
                dot += w * q_vec[t]
        d_norm = math.sqrt(d_sq)
        scores.append(round(dot / (q_norm * d_norm), 4) if d_norm > 0 else 0.0)
    return scores


def analyze_similarity(query: str, candidates: list[str]) -> list[dict[str, Any]]:
    """Score and rank candidate texts against a query using TF-IDF cosine similarity."""
    scores = tfidf_cosine_scores(query, candidates)
    ranked = [
        {"index": i, "text": candidates[i][:240], "score": scores[i]}
        for i in range(len(candidates))
    ]
    ranked.sort(key=lambda item: item["score"], reverse=True)
    return ranked
