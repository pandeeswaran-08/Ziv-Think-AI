from __future__ import annotations

import hashlib
from datetime import datetime, timezone
from typing import Any


def compute_content_hash(text: str) -> str:
    """Deterministic SHA-256 prefix for duplicate document detection."""
    normalized = " ".join((text or "").lower().split())
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()[:24]


class MetadataManager:
    """Manages per-chunk metadata aligned positionally with the vector index."""

    def __init__(self) -> None:
        self.chunks: list[dict[str, Any]] = []
        self.doc_hashes: dict[str, str] = {}  # document_id -> content_hash

    def make_chunk_record(
        self,
        document_id: str,
        chunk_id: str,
        filename: str,
        content: str,
        page_number: int = 1,
        source_type: str = "upload",
        source_url: str | None = None,
        extra_metadata: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        return {
            "document_id": document_id,
            "chunk_id": chunk_id,
            "filename": filename,
            "content": content,
            "page_number": page_number,
            "source_type": source_type,
            "source_url": source_url,
            "metadata": dict(extra_metadata or {}),
            "created_at": datetime.now(timezone.utc).isoformat(),
        }

    def add_records(self, records: list[dict[str, Any]], document_id: str, content_hash: str) -> None:
        self.chunks.extend(records)
        self.doc_hashes[document_id] = content_hash

    def find_duplicate_doc(self, content_hash: str) -> str | None:
        for doc_id, h in self.doc_hashes.items():
            if h == content_hash:
                return doc_id
        return None

    def get_indices_for_doc(self, document_id: str) -> list[int]:
        return [i for i, rec in enumerate(self.chunks) if rec.get("document_id") == document_id]

    def keep_indices(self, indices: list[int]) -> list[dict[str, Any]]:
        self.chunks = [self.chunks[i] for i in indices]
        active_ids = {c.get("document_id") for c in self.chunks}
        self.doc_hashes = {k: v for k, v in self.doc_hashes.items() if k in active_ids}
        return self.chunks

    def clear(self) -> None:
        self.chunks = []
        self.doc_hashes = {}

    def list_documents(self) -> list[dict[str, Any]]:
        grouped: dict[str, dict[str, Any]] = {}
        for rec in self.chunks:
            doc_id = str(rec.get("document_id", ""))
            if doc_id not in grouped:
                grouped[doc_id] = {
                    "document_id": doc_id,
                    "filename": rec.get("filename", "Untitled"),
                    "source_type": rec.get("source_type", "upload"),
                    "source_url": rec.get("source_url"),
                    "chunk_count": 0,
                    "preview": str(rec.get("content", ""))[:200],
                    "created_at": rec.get("created_at"),
                }
            grouped[doc_id]["chunk_count"] += 1
        return list(grouped.values())

    def to_dict(self) -> dict[str, Any]:
        return {"chunks": self.chunks, "doc_hashes": self.doc_hashes}

    def load_dict(self, data: dict[str, Any]) -> None:
        self.chunks = list(data.get("chunks") or [])
        self.doc_hashes = dict(data.get("doc_hashes") or {})
