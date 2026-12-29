from __future__ import annotations

import hashlib
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Literal

from langchain_core.documents import Document

from app.nlp.preprocessing import preprocess_text
from app.rag.chunking import split_pages_into_chunks, split_text_into_chunks
from app.rag.document_loader import LoadedPage, load_document_bytes
from app.rag.hybrid_retriever import hybrid_retrieve
from app.scraper import fetch_public_webpage
from app.vector_db.vector_store import vector_store

SourceType = Literal["upload", "web", "wikipedia"]

MAX_DOCS = 200
MAX_CHUNKS_PER_DOC = 60


def tokenize(text: str) -> list[str]:
    """NLP-preprocessed tokens (Unicode NFC, EN+TA stopwords, light lemmatization)."""
    return preprocess_text(text, remove_stopwords=True, lemmatize=True)["tokens"]


@dataclass
class _IndexedEntry:
    meta: dict[str, Any]
    documents: list[Document]
    token_lists: list[list[str]]


class RagStore:
    """Unified RAG store combining LangChain Documents, BM25, TF-IDF, and persistent Vector DB."""

    def __init__(self) -> None:
        self._entries: dict[str, _IndexedEntry] = {}

    def _register_entry(
        self,
        resolved_id: str,
        clean_title: str,
        source_type: SourceType,
        url: str | None,
        documents: list[Document],
        preview_text: str,
    ) -> dict[str, Any]:
        if resolved_id not in self._entries and len(self._entries) >= MAX_DOCS:
            oldest_key = next(iter(self._entries))
            del self._entries[oldest_key]

        token_lists = [tokenize(f"{clean_title} {d.page_content}") for d in documents]
        meta: dict[str, Any] = {
            "id": resolved_id,
            "title": clean_title,
            "sourceType": source_type,
            "url": url,
            "chunkCount": len(documents),
            "preview": preview_text[:220],
            "indexedAt": datetime.now(timezone.utc).isoformat(),
        }
        self._entries[resolved_id] = _IndexedEntry(
            meta=meta,
            documents=documents,
            token_lists=token_lists,
        )
        return meta

    def ingest(
        self,
        title: str,
        text: str,
        source_type: SourceType = "upload",
        doc_id: str | None = None,
        url: str | None = None,
        page_number: int = 1,
    ) -> dict[str, Any]:
        clean_title = (title or "Untitled").strip()[:180]
        clean_body = (text or "").strip()[:100_000]
        if not clean_body:
            raise ValueError("Document text cannot be empty.")

        resolved_id = (
            doc_id.strip()[:120]
            if doc_id and doc_id.strip()
            else hashlib.sha256(f"{source_type}:{clean_title}:{url or ''}".encode("utf-8")).hexdigest()[:16]
        )

        chunks = split_text_into_chunks(
            text=clean_body,
            page_number=page_number,
            max_chunks=MAX_CHUNKS_PER_DOC,
        )
        documents = [
            Document(
                page_content=chunk.text,
                metadata={
                    "doc_id": resolved_id,
                    "chunk_id": f"{resolved_id}_c{chunk.chunk_index}",
                    "title": clean_title,
                    "page_number": chunk.page_number,
                    "source_type": source_type,
                    "url": url,
                    "chunk_index": chunk.chunk_index,
                },
            )
            for chunk in chunks
        ]
        meta = self._register_entry(
            resolved_id=resolved_id,
            clean_title=clean_title,
            source_type=source_type,
            url=url,
            documents=documents,
            preview_text=clean_body,
        )

        # Mirror into persistent local Vector DB (single unified store)
        vec_res = vector_store.add(
            title=clean_title,
            text=clean_body,
            document_id=resolved_id,
            source_type=source_type,
            source_url=url,
            page_number=page_number,
            allow_duplicate=True,
            persist=True,
        )
        meta["vectorStatus"] = vec_res.get("status", "indexed")
        return meta

    def ingest_pages(
        self,
        title: str,
        pages: list[LoadedPage],
        source_type: SourceType = "upload",
        doc_id: str | None = None,
        url: str | None = None,
        extra_metadata: dict[str, Any] | None = None,
        allow_duplicate: bool = False,
    ) -> dict[str, Any]:
        if not pages:
            raise ValueError("Document contains no readable pages.")

        clean_title = (title or "Untitled").strip()[:180]
        combined_text = "\n\n".join(p.text for p in pages)

        vec_res = vector_store.add_pages(
            title=clean_title,
            pages=[(p.page_number, p.text, {**(extra_metadata or {}), **p.metadata}) for p in pages],
            document_id=doc_id,
            source_type=source_type,
            source_url=url,
            allow_duplicate=allow_duplicate,
            persist=True,
        )

        resolved_id = str(vec_res.get("document_id") or "")
        if vec_res.get("status") == "duplicate":
            return {
                "id": resolved_id,
                "title": clean_title,
                "sourceType": source_type,
                "url": url,
                "chunkCount": int(vec_res.get("chunk_count", 0)),
                "preview": combined_text[:220],
                "vectorStatus": "duplicate",
                "message": vec_res.get("message"),
            }

        chunks = split_pages_into_chunks(
            pages=[(p.page_number, p.text, {**(extra_metadata or {}), **p.metadata}) for p in pages],
            max_chunks=MAX_CHUNKS_PER_DOC,
        )
        documents = [
            Document(
                page_content=chunk.text,
                metadata={
                    "doc_id": resolved_id,
                    "chunk_id": f"{resolved_id}_c{chunk.chunk_index}",
                    "title": clean_title,
                    "page_number": chunk.page_number,
                    "source_type": source_type,
                    "url": url,
                    "chunk_index": chunk.chunk_index,
                    **chunk.metadata,
                },
            )
            for chunk in chunks
        ]
        meta = self._register_entry(
            resolved_id=resolved_id,
            clean_title=clean_title,
            source_type=source_type,
            url=url,
            documents=documents,
            preview_text=combined_text,
        )
        meta["pageCount"] = len(pages)
        meta["vectorStatus"] = vec_res.get("status", "indexed")
        return meta

    def list_documents(self) -> list[dict[str, Any]]:
        if self._entries:
            return [entry.meta for entry in self._entries.values()]
        # After restart, reflect documents persisted in Vector DB
        return [
            {
                "id": d["document_id"],
                "title": d["filename"],
                "sourceType": d["source_type"],
                "url": d.get("source_url"),
                "chunkCount": d["chunk_count"],
                "preview": d.get("preview", ""),
                "indexedAt": d.get("created_at"),
            }
            for d in vector_store.list_documents()
        ]

    def remove(self, doc_id: str) -> bool:
        removed_mem = self._entries.pop(doc_id, None) is not None
        removed_vec = vector_store.delete(doc_id)
        return removed_mem or removed_vec

    def retrieve(
        self,
        query: str,
        top_k: int = 4,
        source_type_filter: SourceType | None = None,
    ) -> list[tuple[Document, float]]:
        """Hybrid retrieval: Vector DB Cosine + BM25 + TF-IDF -> RRF -> Rerank."""
        docs: list[Document] = []
        token_lists: list[list[str]] = []
        for entry in self._entries.values():
            if source_type_filter and entry.meta.get("sourceType") != source_type_filter:
                continue
            for doc, tl in zip(entry.documents, entry.token_lists):
                docs.append(doc)
                token_lists.append(tl)

        return hybrid_retrieve(
            query=query,
            docs=docs,
            token_lists=token_lists,
            top_k=top_k,
            source_type_filter=source_type_filter,
            store=vector_store,
        )


rag_store = RagStore()


def ingest_document(
    title: str,
    text: str,
    source_type: SourceType = "upload",
    doc_id: str | None = None,
    url: str | None = None,
) -> dict[str, Any]:
    return rag_store.ingest(title=title, text=text, source_type=source_type, doc_id=doc_id, url=url)


def ingest_uploaded_file(
    filename: str,
    data: bytes,
    doc_id: str | None = None,
    source_type: SourceType = "upload",
    allow_duplicate: bool = False,
) -> dict[str, Any]:
    pages = load_document_bytes(filename, data)
    return rag_store.ingest_pages(
        title=filename,
        pages=pages,
        source_type=source_type,
        doc_id=doc_id,
        allow_duplicate=allow_duplicate,
    )


def list_indexed_documents() -> list[dict[str, Any]]:
    return rag_store.list_documents()


def remove_indexed_document(doc_id: str) -> bool:
    return rag_store.remove(doc_id)


async def scrape_and_index_url(raw_url: str) -> dict[str, Any]:
    scraped = await fetch_public_webpage(raw_url)
    indexed = rag_store.ingest(
        title=scraped["title"],
        text=scraped["text"],
        source_type="web",
        url=scraped["url"],
    )
    return {
        "url": scraped["url"],
        "title": scraped["title"],
        "text": scraped["text"][:15_000],
        "indexedDoc": {"id": indexed["id"], "chunkCount": indexed["chunkCount"]},
    }


__all__ = [
    "SourceType",
    "RagStore",
    "rag_store",
    "tokenize",
    "ingest_document",
    "ingest_uploaded_file",
    "list_indexed_documents",
    "remove_indexed_document",
    "scrape_and_index_url",
]
