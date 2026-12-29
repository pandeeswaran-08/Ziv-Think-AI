from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from langchain_text_splitters import RecursiveCharacterTextSplitter

from app.nlp.preprocessing import clean_text

DEFAULT_CHUNK_SIZE = 750
DEFAULT_CHUNK_OVERLAP = 120
DEFAULT_MAX_CHUNKS_PER_DOC = 80

_SPLITTER = RecursiveCharacterTextSplitter(
    chunk_size=DEFAULT_CHUNK_SIZE,
    chunk_overlap=DEFAULT_CHUNK_OVERLAP,
    separators=["\n\n", "\n", ". ", " ", ""],
)


@dataclass
class TextChunk:
    text: str
    page_number: int = 1
    chunk_index: int = 0
    metadata: dict[str, Any] = field(default_factory=dict)


def split_text_into_chunks(
    text: str,
    page_number: int = 1,
    max_chunks: int = DEFAULT_MAX_CHUNKS_PER_DOC,
    extra_metadata: dict[str, Any] | None = None,
) -> list[TextChunk]:
    """Clean text via the NLP module and split into overlapping LangChain chunks."""
    cleaned = clean_text(text, lowercase=False)
    if not cleaned:
        return []
    raw_chunks = _SPLITTER.split_text(cleaned)[:max_chunks]
    return [
        TextChunk(
            text=chunk,
            page_number=page_number,
            chunk_index=idx,
            metadata=dict(extra_metadata or {}),
        )
        for idx, chunk in enumerate(raw_chunks)
    ]


def split_pages_into_chunks(
    pages: list[tuple[int, str, dict[str, Any]]],
    max_chunks: int = DEFAULT_MAX_CHUNKS_PER_DOC,
) -> list[TextChunk]:
    """Split multi-page document tuples (page_number, text, metadata) preserving page numbers."""
    all_chunks: list[TextChunk] = []
    running_idx = 0
    for page_number, raw_text, page_meta in pages:
        if running_idx >= max_chunks:
            break
        remaining = max_chunks - running_idx
        page_chunks = split_text_into_chunks(
            text=raw_text,
            page_number=page_number,
            max_chunks=remaining,
            extra_metadata=page_meta,
        )
        for chunk in page_chunks:
            chunk.chunk_index = running_idx
            all_chunks.append(chunk)
            running_idx += 1
    return all_chunks
