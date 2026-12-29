from __future__ import annotations

import re
from typing import Any

from app.vector_db.embedding_manager import EmbeddingManager
from app.vector_db.index_manager import IndexManager, MetricType
from app.vector_db.metadata_manager import MetadataManager


def run_similarity_search(
    query: str,
    embedding_manager: EmbeddingManager,
    index_manager: IndexManager,
    metadata_manager: MetadataManager,
    top_k: int = 5,
    metric: MetricType = "cosine",
    min_score: float | None = None,
    source_type: str | None = None,
    document_id: str | None = None,
    dedupe: bool = True,
) -> list[dict[str, Any]]:
    """Run vector similarity search with threshold filtering, metadata filtering, and dedupe."""
    if not query or not query.strip() or index_manager.ntotal == 0:
        return []

    q_vec = embedding_manager.embed_query(query)
    # Over-fetch slightly so metadata filtering & dedupe still yield top_k results
    fetch_k = min(index_manager.ntotal, max(top_k * 4, 20))
    raw_hits = index_manager.search(q_vec, top_k=fetch_k, metric=metric)

    results: list[dict[str, Any]] = []
    seen_content: set[str] = set()

    for idx, raw_score in raw_hits:
        if idx < 0 or idx >= len(metadata_manager.chunks):
            continue
        rec = metadata_manager.chunks[idx]

        # Metadata filters
        if source_type and rec.get("source_type") != source_type:
            continue
        if document_id and rec.get("document_id") != document_id:
            continue

        # Score threshold
        if min_score is not None:
            if metric == "l2":
                if raw_score > min_score:
                    continue
            else:
                if raw_score < min_score:
                    continue

        # Deduplicate identical snippets
        if dedupe:
            fp = re.sub(r"\s+", " ", str(rec.get("content", "")).lower()).strip()[:200]
            if fp in seen_content:
                continue
            seen_content.add(fp)

        results.append(
            {
                "document_id": rec.get("document_id"),
                "chunk_id": rec.get("chunk_id"),
                "filename": rec.get("filename"),
                "content": rec.get("content"),
                "page_number": rec.get("page_number", 1),
                "source_type": rec.get("source_type"),
                "source_url": rec.get("source_url"),
                "score": round(raw_score, 4),
                "metric": metric,
                "metadata": rec.get("metadata", {}),
                "created_at": rec.get("created_at"),
            }
        )
        if len(results) >= top_k:
            break

    return results
