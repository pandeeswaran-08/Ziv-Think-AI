from __future__ import annotations

import hashlib
from typing import Any

from langchain_text_splitters import RecursiveCharacterTextSplitter

from app.nlp.preprocessing import clean_text
from app.vector_db.embedding_manager import EmbeddingManager
from app.vector_db.index_manager import IndexManager
from app.vector_db.metadata_manager import MetadataManager, compute_content_hash
from app.vector_db.persistence import VectorPersistence

_SPLITTER = RecursiveCharacterTextSplitter(
    chunk_size=750,
    chunk_overlap=120,
    separators=["\n\n", "\n", ". ", " ", ""],
)
MAX_CHUNKS_PER_DOC = 80


class DocumentManager:
    """High-level document lifecycle manager (add, update, delete, reindex, duplicate detection)."""

    def __init__(
        self,
        embedding_manager: EmbeddingManager,
        index_manager: IndexManager,
        metadata_manager: MetadataManager,
        persistence: VectorPersistence,
    ) -> None:
        self.embedder = embedding_manager
        self.indexer = index_manager
        self.meta = metadata_manager
        self.persistence = persistence

    def _persist(self) -> None:
        self.persistence.save(
            vectors=self.indexer.vectors,
            metadata=self.meta.to_dict(),
            faiss_index=self.indexer.faiss_index,
        )

    def add_document(
        self,
        title: str,
        text: str,
        document_id: str | None = None,
        source_type: str = "upload",
        source_url: str | None = None,
        page_number: int = 1,
        extra_metadata: dict[str, Any] | None = None,
        allow_duplicate: bool = False,
        persist: bool = True,
    ) -> dict[str, Any]:
        cleaned = clean_text(text, lowercase=False)
        if not cleaned:
            raise ValueError("Document text cannot be empty.")

        content_hash = compute_content_hash(cleaned)
        if not allow_duplicate:
            dup_id = self.meta.find_duplicate_doc(content_hash)
            if dup_id and dup_id != document_id:
                return {
                    "status": "duplicate",
                    "document_id": dup_id,
                    "chunk_count": len(self.meta.get_indices_for_doc(dup_id)),
                    "message": f"Duplicate content already indexed under document_id '{dup_id}'.",
                }

        resolved_id = (
            document_id.strip()[:120]
            if document_id and document_id.strip()
            else hashlib.sha256(f"{source_type}:{title}:{source_url or ''}:{content_hash}".encode("utf-8")).hexdigest()[:16]
        )

        # If updating an existing ID, remove old chunks first to prevent duplicates
        if self.meta.get_indices_for_doc(resolved_id):
            self.delete_document(resolved_id, persist=False)

        raw_chunks = _SPLITTER.split_text(cleaned)[:MAX_CHUNKS_PER_DOC]
        vectors = self.embedder.embed_texts(raw_chunks)
        records = [
            self.meta.make_chunk_record(
                document_id=resolved_id,
                chunk_id=f"{resolved_id}_c{idx}",
                filename=title.strip()[:180] or "Untitled",
                content=chunk,
                page_number=page_number,
                source_type=source_type,
                source_url=source_url,
                extra_metadata=extra_metadata,
            )
            for idx, chunk in enumerate(raw_chunks)
        ]

        self.indexer.add(vectors)
        self.meta.add_records(records, resolved_id, content_hash)
        if persist:
            self._persist()

        return {
            "status": "indexed",
            "document_id": resolved_id,
            "filename": title.strip()[:180] or "Untitled",
            "chunk_count": len(records),
            "content_hash": content_hash,
        }

    def add_pages(
        self,
        title: str,
        pages: list[tuple[int, str, dict[str, Any]]],
        document_id: str | None = None,
        source_type: str = "upload",
        source_url: str | None = None,
        allow_duplicate: bool = False,
        persist: bool = True,
    ) -> dict[str, Any]:
        """Page-aware ingestion preserving exact page_number per chunk."""
        if not pages:
            raise ValueError("Document pages cannot be empty.")

        cleaned_pages: list[tuple[int, str, dict[str, Any]]] = []
        for page_num, text, meta in pages:
            cleaned = clean_text(text, lowercase=False)
            if cleaned:
                cleaned_pages.append((max(1, int(page_num)), cleaned, dict(meta or {})))

        if not cleaned_pages:
            raise ValueError("Document text cannot be empty.")

        combined = "\n\n".join(text for _, text, _ in cleaned_pages)
        content_hash = compute_content_hash(combined)
        if not allow_duplicate:
            dup_id = self.meta.find_duplicate_doc(content_hash)
            if dup_id and dup_id != document_id:
                return {
                    "status": "duplicate",
                    "document_id": dup_id,
                    "chunk_count": len(self.meta.get_indices_for_doc(dup_id)),
                    "message": f"Duplicate content already indexed under document_id '{dup_id}'.",
                }

        resolved_id = (
            document_id.strip()[:120]
            if document_id and document_id.strip()
            else hashlib.sha256(f"{source_type}:{title}:{source_url or ''}:{content_hash}".encode("utf-8")).hexdigest()[:16]
        )
        if self.meta.get_indices_for_doc(resolved_id):
            self.delete_document(resolved_id, persist=False)

        chunk_texts: list[str] = []
        chunk_meta: list[tuple[int, dict[str, Any]]] = []
        for page_num, text, pmeta in cleaned_pages:
            if len(chunk_texts) >= MAX_CHUNKS_PER_DOC:
                break
            remaining = MAX_CHUNKS_PER_DOC - len(chunk_texts)
            for piece in _SPLITTER.split_text(text)[:remaining]:
                chunk_texts.append(piece)
                chunk_meta.append((page_num, pmeta))

        vectors = self.embedder.embed_texts(chunk_texts)
        records = [
            self.meta.make_chunk_record(
                document_id=resolved_id,
                chunk_id=f"{resolved_id}_c{idx}",
                filename=title.strip()[:180] or "Untitled",
                content=chunk_texts[idx],
                page_number=chunk_meta[idx][0],
                source_type=source_type,
                source_url=source_url,
                extra_metadata=chunk_meta[idx][1],
            )
            for idx in range(len(chunk_texts))
        ]

        self.indexer.add(vectors)
        self.meta.add_records(records, resolved_id, content_hash)
        if persist:
            self._persist()

        return {
            "status": "indexed",
            "document_id": resolved_id,
            "filename": title.strip()[:180] or "Untitled",
            "chunk_count": len(records),
            "page_count": len(cleaned_pages),
            "content_hash": content_hash,
        }

    def update_document(
        self,
        document_id: str,
        title: str,
        text: str,
        source_type: str = "upload",
        source_url: str | None = None,
        page_number: int = 1,
        extra_metadata: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        # Remove old chunks first, then re-add with the same document_id
        existed = self.delete_document(document_id, persist=False)
        res = self.add_document(
            title=title,
            text=text,
            document_id=document_id,
            source_type=source_type,
            source_url=source_url,
            page_number=page_number,
            extra_metadata=extra_metadata,
            allow_duplicate=True,
            persist=True,
        )
        res["updated"] = existed
        return res

    def delete_document(self, document_id: str, persist: bool = True) -> bool:
        drop_set = set(self.meta.get_indices_for_doc(document_id))
        if not drop_set:
            return False
        keep = [i for i in range(len(self.meta.chunks)) if i not in drop_set]
        self.indexer.keep_indices(keep)
        self.meta.keep_indices(keep)
        if persist:
            self._persist()
        return True

    def reindex_all(self) -> dict[str, Any]:
        """Re-embed every stored chunk cleanly and persist the rebuilt index."""
        if not self.meta.chunks:
            self.indexer.reset(self.embedder.dim)
            self._persist()
            return {"status": "reindexed", "total_chunks": 0}
        texts = [str(rec.get("content", "")) for rec in self.meta.chunks]
        vectors = self.embedder.embed_texts(texts)
        self.indexer.load_vectors(vectors)
        self._persist()
        return {"status": "reindexed", "total_chunks": self.indexer.ntotal}

    def clear_all(self) -> dict[str, Any]:
        self.indexer.reset(self.embedder.dim)
        self.meta.clear()
        self.persistence.clear_files()
        return {"status": "cleared", "total_chunks": 0}
