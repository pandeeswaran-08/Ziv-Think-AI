from __future__ import annotations

import os
from pathlib import Path
from typing import Any

import psutil

from app.config import settings
from app.vector_db.document_manager import DocumentManager
from app.vector_db.embedding_manager import EmbeddingManager
from app.vector_db.index_manager import IndexManager, MetricType
from app.vector_db.metadata_manager import MetadataManager
from app.vector_db.persistence import VectorPersistence
from app.vector_db.remote_client import RemoteVectorStore
from app.vector_db.similarity_search import run_similarity_search

DEFAULT_INDEX_DIR = (
    Path(settings.vector_index_dir)
    if settings.vector_index_dir
    else Path(__file__).resolve().parents[2] / "data" / "vector_index"
)


def _process_memory_mb() -> float:
    try:
        return round(psutil.Process(os.getpid()).memory_info().rss / (1024 * 1024), 1)
    except Exception:
        return 0.0


class LocalVectorStore:
    """Unified persistent local vector database facade for Ziv Think."""

    def __init__(self, index_dir: str | Path = DEFAULT_INDEX_DIR) -> None:
        self.persistence = VectorPersistence(index_dir)
        self.embedder = EmbeddingManager()
        self.indexer = IndexManager(dim=self.embedder.dim)
        self.meta = MetadataManager()
        self.docs = DocumentManager(self.embedder, self.indexer, self.meta, self.persistence)
        self.load_from_disk()

    def load_from_disk(self) -> bool:
        vectors, meta_dict = self.persistence.load()
        if vectors is None or meta_dict is None:
            return False
        self.meta.load_dict(meta_dict)
        if vectors.shape[0] == len(self.meta.chunks):
            self.indexer.load_vectors(vectors)
            return True
        return False

    def add(self, **kwargs: Any) -> dict[str, Any]:
        return self.docs.add_document(**kwargs)

    def add_pages(self, **kwargs: Any) -> dict[str, Any]:
        return self.docs.add_pages(**kwargs)

    def update(self, **kwargs: Any) -> dict[str, Any]:
        return self.docs.update_document(**kwargs)

    def delete(self, document_id: str) -> bool:
        return self.docs.delete_document(document_id)

    def reindex(self) -> dict[str, Any]:
        self.embedder.clear_cache()
        return self.docs.reindex_all()

    def clear(self) -> dict[str, Any]:
        self.embedder.clear_cache()
        return self.docs.clear_all()

    def backup(self, label: str | None = None) -> dict[str, Any]:
        return self.persistence.backup(label=label)

    def restore(self, backup_name: str) -> bool:
        ok = self.persistence.restore(backup_name)
        if ok:
            self.embedder.clear_cache()
            self.load_from_disk()
        return ok

    def search(
        self,
        query: str,
        top_k: int = 5,
        metric: MetricType = "cosine",
        min_score: float | None = None,
        source_type: str | None = None,
        document_id: str | None = None,
        dedupe: bool = True,
    ) -> list[dict[str, Any]]:
        return run_similarity_search(
            query=query,
            embedding_manager=self.embedder,
            index_manager=self.indexer,
            metadata_manager=self.meta,
            top_k=top_k,
            metric=metric,
            min_score=min_score,
            source_type=source_type,
            document_id=document_id,
            dedupe=dedupe,
        )

    def list_documents(self) -> list[dict[str, Any]]:
        return self.meta.list_documents()

    def stats(self) -> dict[str, Any]:
        docs = self.meta.list_documents()
        return {
            "backend": self.indexer.backend,
            "totalDocuments": len(docs),
            "totalChunks": self.indexer.ntotal,
            "embedding": self.embedder.info(),
            "indexDir": str(self.persistence.base_dir),
            "persisted": self.persistence.vectors_path.exists() and self.persistence.metadata_path.exists(),
            "memoryMb": _process_memory_mb(),
            "backups": self.persistence.list_backups(),
            "documents": docs,
        }

    def health(self) -> dict[str, Any]:
        return {
            "ok": True,
            "backend": self.indexer.backend,
            "totalChunks": self.indexer.ntotal,
            "totalDocuments": len(self.meta.list_documents()),
            "faissAvailable": self.indexer.faiss_index is not None,
            "embeddingModel": self.embedder.info()["backend"],
            "memoryMb": _process_memory_mb(),
            "device": "cpu",
        }


def build_vector_store() -> LocalVectorStore | RemoteVectorStore:
    if settings.vector_db_url:
        return RemoteVectorStore(
            base_url=settings.vector_db_url,
            api_key=settings.vector_db_api_key(),
        )
    return LocalVectorStore()


vector_store = build_vector_store()
