from __future__ import annotations

from typing import Any

from langchain_core.documents import Document

from app.vector_db.index_manager import MetricType
from app.vector_db.vector_store import LocalVectorStore, vector_store


def retrieve_from_vector_db(
    query: str,
    top_k: int = 6,
    metric: MetricType = "cosine",
    min_score: float | None = None,
    source_type: str | None = None,
    document_id: str | None = None,
    store: LocalVectorStore | None = None,
) -> list[tuple[Document, float]]:
    """Retrieve semantic matches from the local persistent Vector DB."""
    active_store = store or vector_store
    hits = active_store.search(
        query=query,
        top_k=top_k,
        metric=metric,
        min_score=min_score,
        source_type=source_type,
        document_id=document_id,
        dedupe=True,
    )
    results: list[tuple[Document, float]] = []
    for hit in hits:
        doc = Document(
            page_content=str(hit.get("content", "")),
            metadata={
                "doc_id": hit.get("document_id"),
                "chunk_id": hit.get("chunk_id"),
                "title": hit.get("filename") or "Document",
                "page_number": hit.get("page_number", 1),
                "source_type": hit.get("source_type") or "upload",
                "url": hit.get("source_url"),
                "retrieval_source": "vector",
                "extra": hit.get("metadata") or {},
            },
        )
        results.append((doc, float(hit.get("score", 0.0))))
    return results


def retrieve_vector_records(
    query: str,
    top_k: int = 6,
    source_type: str | None = None,
    store: LocalVectorStore | None = None,
) -> list[dict[str, Any]]:
    active_store = store or vector_store
    return active_store.search(
        query=query,
        top_k=top_k,
        metric="cosine",
        source_type=source_type,
        dedupe=True,
    )
