from __future__ import annotations

from typing import Any

from langchain_core.documents import Document


def format_context_with_citations(
    hits: list[tuple[Document, float]],
    max_items: int = 6,
) -> tuple[str, list[dict[str, Any]]]:
    """Build grounded context text and structured citations from retrieved Documents."""
    snippets: list[str] = []
    citations: list[dict[str, Any]] = []
    seen_titles: set[str] = set()

    for doc, score in hits[:max_items]:
        title = str(doc.metadata.get("title") or "Document")
        page = int(doc.metadata.get("page_number") or 1)
        source_type = str(doc.metadata.get("source_type") or "upload")
        url = doc.metadata.get("url")
        chunk_id = doc.metadata.get("chunk_id")
        snippets.append(
            f"[Document: {title} | page={page} | score={score:.2f}]\n{doc.page_content}"
        )
        if title not in seen_titles:
            seen_titles.add(title)
            citation: dict[str, Any] = {
                "title": title,
                "sourceType": source_type,
                "pageNumber": page,
                "score": round(float(score), 4),
            }
            if url:
                citation["url"] = url
            if chunk_id:
                citation["chunkId"] = chunk_id
            citations.append(citation)

    if not snippets:
        return "", []

    joined = "\n\n".join(snippets)
    context_block = (
        "Use the following retrieved context to ground your answer accurately. "
        "Cite source titles naturally when relevant, and do not invent facts outside the context.\n\n"
        f"{joined}"
    )
    return context_block, citations
