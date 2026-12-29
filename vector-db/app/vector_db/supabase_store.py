from __future__ import annotations

import hashlib
import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx
import numpy as np
import psutil
from langchain_text_splitters import RecursiveCharacterTextSplitter

from app.nlp_clean import clean_text
from app.vector_db.embedding_manager import EmbeddingManager
from app.vector_db.index_manager import MetricType
from app.vector_db.metadata_manager import compute_content_hash
from app.vector_db.persistence import VectorPersistence

_SPLITTER = RecursiveCharacterTextSplitter(
    chunk_size=750,
    chunk_overlap=120,
    separators=["\n\n", "\n", ". ", " ", ""],
)
MAX_CHUNKS_PER_DOC = 80


class SupabaseVectorStoreError(RuntimeError):
    """Raised when Supabase pgvector REST/RPC requests fail or schema is missing."""


def _process_memory_mb() -> float:
    try:
        return round(psutil.Process(os.getpid()).memory_info().rss / (1024 * 1024), 1)
    except Exception:
        return 0.0


def _vec_literal(vec: np.ndarray) -> str:
    flat = np.asarray(vec, dtype=np.float32).reshape(-1)
    return "[" + ",".join(f"{float(v):.6f}" for v in flat) + "]"


class _SupabaseIndexerView:
    """Attribute proxy matching IndexManager.backend and IndexManager.ntotal."""

    backend = "supabase-pgvector"

    def __init__(self, store: "SupabaseVectorStore") -> None:
        self._store = store

    @property
    def ntotal(self) -> int:
        return self._store.count_chunks()


class SupabaseVectorStore:
    """Persistent Postgres + pgvector storage backend via Supabase PostgREST/RPC."""

    def __init__(
        self,
        supabase_url: str,
        supabase_key: str,
        index_dir: str | Path,
        timeout: float = 25.0,
        http_client: httpx.Client | None = None,
    ) -> None:
        url = supabase_url.strip().rstrip("/")
        if url and not url.startswith(("http://", "https://")):
            url = f"https://{url}"
        self.supabase_url = url
        self.supabase_key = supabase_key.strip()
        self.persistence = VectorPersistence(index_dir)
        self.embedder = EmbeddingManager()
        self.indexer = _SupabaseIndexerView(self)
        self._headers = {
            "apikey": self.supabase_key,
            "Authorization": f"Bearer {self.supabase_key}",
            "Content-Type": "application/json",
        }
        self._owns_client = http_client is None
        self._client = http_client or httpx.Client(
            base_url=self.supabase_url,
            headers=self._headers,
            timeout=timeout,
        )

    def close(self) -> None:
        if self._owns_client:
            self._client.close()

    def _request(
        self,
        method: str,
        path: str,
        *,
        params: dict[str, Any] | None = None,
        json_body: Any = None,
        extra_headers: dict[str, str] | None = None,
    ) -> httpx.Response:
        headers = dict(self._headers)
        if extra_headers:
            headers.update(extra_headers)
        try:
            kwargs: dict[str, Any] = {"headers": headers}
            if params:
                kwargs["params"] = params
            if json_body is not None:
                kwargs["json"] = json_body
            res = self._client.request(method, path, **kwargs)
        except httpx.HTTPError as exc:
            raise SupabaseVectorStoreError(f"Supabase unreachable at {self.supabase_url}: {exc}") from exc

        if res.status_code >= 400:
            detail = res.text
            code = ""
            try:
                payload = res.json()
                code = str(payload.get("code") or "")
                detail = str(payload.get("message") or payload.get("detail") or payload.get("hint") or detail)
            except Exception:
                pass
            low = detail.lower()
            if code == "PGRST205" or "does not exist" in low or "could not find the table" in low:
                raise SupabaseVectorStoreError(
                    "Supabase pgvector tables/RPC are not initialized yet. Run vector-db/supabase_schema.sql in Supabase SQL Editor."
                )
            raise SupabaseVectorStoreError(f"Supabase error ({res.status_code}): {detail}")
        return res

    def count_chunks(self) -> int:
        try:
            res = self._request(
                "GET",
                "/rest/v1/ziv_chunks",
                params={"select": "id", "limit": "1"},
                extra_headers={"Prefer": "count=exact"},
            )
            content_range = res.headers.get("content-range", "")
            if "/" in content_range:
                total_str = content_range.split("/")[-1].strip()
                if total_str.isdigit():
                    return int(total_str)
            rows = res.json() if res.content else []
            return len(rows)
        except Exception:
            return 0

    def add(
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
        return self.add_pages(
            title=title,
            pages=[(page_number, text, extra_metadata or {})],
            document_id=document_id,
            source_type=source_type,
            source_url=source_url,
            allow_duplicate=allow_duplicate,
            persist=persist,
        )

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
        del persist
        if not pages:
            raise ValueError("Document pages cannot be empty.")

        cleaned_pages: list[tuple[int, str, dict[str, Any]]] = []
        for page_num, text, meta in pages:
            cleaned = clean_text(text, lowercase=False)
            if cleaned:
                cleaned_pages.append((max(1, int(page_num)), cleaned, dict(meta or {})))

        if not cleaned_pages:
            raise ValueError("Document text cannot be empty.")

        combined = "\n\n".join(t for _, t, _ in cleaned_pages)
        content_hash = compute_content_hash(combined)
        if not allow_duplicate:
            dup_res = self._request(
                "GET",
                "/rest/v1/ziv_documents",
                params={"content_hash": f"eq.{content_hash}", "select": "document_id", "limit": "1"},
            )
            dup_rows = dup_res.json() if dup_res.content else []
            if dup_rows:
                dup_id = str(dup_rows[0]["document_id"])
                if dup_id != document_id:
                    cnt_res = self._request(
                        "GET",
                        "/rest/v1/ziv_chunks",
                        params={"document_id": f"eq.{dup_id}", "select": "id"},
                    )
                    cnt_rows = cnt_res.json() if cnt_res.content else []
                    return {
                        "status": "duplicate",
                        "document_id": dup_id,
                        "chunk_count": len(cnt_rows),
                        "message": f"Duplicate content already indexed under document_id '{dup_id}'.",
                    }

        resolved_id = (
            document_id.strip()[:120]
            if document_id and document_id.strip()
            else hashlib.sha256(f"{source_type}:{title}:{source_url or ''}:{content_hash}".encode("utf-8")).hexdigest()[:16]
        )

        # Remove old chunks/doc before inserting fresh ones to guarantee no duplicates
        self.delete(resolved_id)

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
        now_iso = datetime.now(timezone.utc).isoformat()
        clean_title = (title or "Untitled").strip()[:180]
        doc_row = {
            "document_id": resolved_id,
            "title": clean_title,
            "source_type": source_type,
            "source_url": source_url,
            "content_hash": content_hash,
            "chunk_count": len(chunk_texts),
            "preview": (chunk_texts[0] if chunk_texts else "")[:200],
            "created_at": now_iso,
            "updated_at": now_iso,
        }
        self._request(
            "POST",
            "/rest/v1/ziv_documents",
            json_body=doc_row,
            extra_headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
        )

        chunk_rows = [
            {
                "document_id": resolved_id,
                "chunk_id": f"{resolved_id}_c{idx}",
                "filename": clean_title,
                "content": chunk_text,
                "page_number": chunk_meta[idx][0],
                "source_type": source_type,
                "source_url": source_url,
                "metadata": chunk_meta[idx][1],
                "embedding": _vec_literal(vectors[idx]),
                "created_at": now_iso,
            }
            for idx, chunk_text in enumerate(chunk_texts)
        ]
        self._request(
            "POST",
            "/rest/v1/ziv_chunks",
            json_body=chunk_rows,
            extra_headers={"Prefer": "return=minimal"},
        )

        return {
            "status": "indexed",
            "document_id": resolved_id,
            "title": clean_title,
            "chunk_count": len(chunk_rows),
            "page_count": len(cleaned_pages),
            "content_hash": content_hash,
            "backend": self.indexer.backend,
            "embedding": self.embedder.info(),
        }

    def update(
        self,
        document_id: str,
        title: str,
        text: str,
        source_type: str = "upload",
        source_url: str | None = None,
        page_number: int = 1,
        extra_metadata: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        if not document_id or not document_id.strip():
            raise ValueError("document_id is required for update.")
        clean_id = document_id.strip()
        existed = self.delete(clean_id)
        res = self.add(
            title=title,
            text=text,
            document_id=clean_id,
            source_type=source_type,
            source_url=source_url,
            page_number=page_number,
            extra_metadata=extra_metadata,
            allow_duplicate=True,
        )
        res["updated"] = True
        res["replaced_existing"] = existed
        return res

    def delete(self, document_id: str) -> bool:
        clean_id = (document_id or "").strip()
        if not clean_id:
            return False
        res = self._request(
            "DELETE",
            "/rest/v1/ziv_documents",
            params={"document_id": f"eq.{clean_id}"},
            extra_headers={"Prefer": "return=representation"},
        )
        rows = res.json() if res.content else []
        return len(rows) > 0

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
        if not query or not query.strip():
            return []

        q_vec = self.embedder.embed_query(query)
        fetch_k = min(50, max(top_k * 4, 20))
        res = self._request(
            "POST",
            "/rest/v1/rpc/match_ziv_chunks",
            json_body={
                "query_embedding": _vec_literal(q_vec),
                "match_count": fetch_k,
                "metric": metric,
                "filter_source_type": source_type,
                "filter_document_id": document_id,
            },
        )
        raw_rows = res.json() if res.content else []

        results: list[dict[str, Any]] = []
        seen_content: set[str] = set()
        for row in raw_rows:
            raw_score = float(row.get("score", 0.0))
            if min_score is not None:
                if metric == "l2" and raw_score > min_score:
                    continue
                if metric != "l2" and raw_score < min_score:
                    continue

            content = str(row.get("content", ""))
            if dedupe:
                fp = re.sub(r"\s+", " ", content.lower()).strip()[:200]
                if fp in seen_content:
                    continue
                seen_content.add(fp)

            results.append(
                {
                    "document_id": row.get("document_id"),
                    "chunk_id": row.get("chunk_id"),
                    "filename": row.get("filename"),
                    "content": content,
                    "page_number": row.get("page_number", 1),
                    "source_type": row.get("source_type"),
                    "source_url": row.get("source_url"),
                    "score": round(raw_score, 4),
                    "metric": metric,
                    "metadata": row.get("metadata") or {},
                    "created_at": row.get("created_at"),
                }
            )
            if len(results) >= top_k:
                break
        return results

    def list_documents(self) -> list[dict[str, Any]]:
        res = self._request(
            "GET",
            "/rest/v1/ziv_documents",
            params={
                "select": "document_id,title,source_type,source_url,chunk_count,preview,created_at,updated_at",
                "order": "updated_at.desc",
            },
        )
        rows = res.json() if res.content else []
        return [
            {
                "document_id": r.get("document_id"),
                "filename": r.get("title", "Untitled"),
                "source_type": r.get("source_type", "upload"),
                "source_url": r.get("source_url"),
                "chunk_count": int(r.get("chunk_count", 0)),
                "preview": str(r.get("preview", ""))[:200],
                "created_at": r.get("created_at"),
            }
            for r in rows
        ]

    def reindex(self) -> dict[str, Any]:
        self.embedder.clear_cache()
        res = self._request(
            "GET",
            "/rest/v1/ziv_chunks",
            params={"select": "chunk_id,document_id,content", "order": "id.asc"},
        )
        chunks = res.json() if res.content else []
        if not chunks:
            return {"status": "reindexed", "chunk_count": 0, "document_count": 0, "backend": self.indexer.backend}

        vectors = self.embedder.embed_texts([str(c["content"]) for c in chunks])
        for idx, ch in enumerate(chunks):
            self._request(
                "PATCH",
                "/rest/v1/ziv_chunks",
                params={"chunk_id": f"eq.{ch['chunk_id']}"},
                json_body={"embedding": _vec_literal(vectors[idx])},
                extra_headers={"Prefer": "return=minimal"},
            )
        doc_count = len({c["document_id"] for c in chunks})
        return {
            "status": "reindexed",
            "chunk_count": len(chunks),
            "document_count": doc_count,
            "backend": self.indexer.backend,
        }

    def clear(self) -> dict[str, Any]:
        self.embedder.clear_cache()
        self._request(
            "DELETE",
            "/rest/v1/ziv_documents",
            params={"document_id": "neq.__none__"},
            extra_headers={"Prefer": "return=minimal"},
        )
        return {"status": "cleared", "chunk_count": 0, "document_count": 0, "backend": self.indexer.backend}

    def backup(self, label: str | None = None) -> dict[str, Any]:
        self.persistence.ensure_dir()
        self.persistence.backups_dir.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        safe_label = self.persistence._safe_name(label) if label and label.strip() else None
        name = f"{stamp}_{safe_label}" if safe_label else stamp
        target = (self.persistence.backups_dir / name).resolve()
        if self.persistence.backups_dir.resolve() not in target.parents:
            raise ValueError("Invalid backup path.")
        target.mkdir(parents=True, exist_ok=True)

        docs = self._request("GET", "/rest/v1/ziv_documents", params={"select": "*"}).json()
        chunks = self._request("GET", "/rest/v1/ziv_chunks", params={"select": "*", "order": "id.asc"}).json()
        snap_path = target / "supabase_snapshot.json"
        snap_path.write_text(
            json.dumps({"documents": docs, "chunks": chunks}, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        return {"backupName": name, "path": str(target), "files": ["supabase_snapshot.json"]}

    def restore(self, backup_name: str) -> bool:
        try:
            safe = self.persistence._safe_name(backup_name)
        except ValueError:
            return False
        source = (self.persistence.backups_dir / safe).resolve()
        if self.persistence.backups_dir.resolve() not in source.parents:
            return False
        snap_path = source / "supabase_snapshot.json"
        if not snap_path.exists():
            return False

        snap = json.loads(snap_path.read_text(encoding="utf-8"))
        self.clear()
        docs = list(snap.get("documents") or [])
        if docs:
            self._request(
                "POST",
                "/rest/v1/ziv_documents",
                json_body=docs,
                extra_headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
            )
        chunks = [
            {
                "document_id": c["document_id"],
                "chunk_id": c["chunk_id"],
                "filename": c["filename"],
                "content": c["content"],
                "page_number": c.get("page_number", 1),
                "source_type": c.get("source_type", "upload"),
                "source_url": c.get("source_url"),
                "metadata": c.get("metadata") or {},
                "embedding": c["embedding"],
                "created_at": c.get("created_at"),
            }
            for c in (snap.get("chunks") or [])
        ]
        if chunks:
            self._request(
                "POST",
                "/rest/v1/ziv_chunks",
                json_body=chunks,
                extra_headers={"Prefer": "return=minimal"},
            )
        self.embedder.clear_cache()
        return True

    def stats(self) -> dict[str, Any]:
        docs = self.list_documents()
        total_chunks = sum(int(d.get("chunk_count", 0)) for d in docs)
        return {
            "backend": self.indexer.backend,
            "mode": "supabase-pgvector",
            "supabaseUrl": self.supabase_url,
            "totalDocuments": len(docs),
            "totalChunks": total_chunks,
            "embedding": self.embedder.info(),
            "persisted": True,
            "memoryMb": _process_memory_mb(),
            "backups": self.persistence.list_backups(),
            "documents": docs,
        }

    def health(self) -> dict[str, Any]:
        schema_ready = True
        schema_error: str | None = None
        total_docs = 0
        total_chunks = 0
        try:
            docs = self.list_documents()
            total_docs = len(docs)
            total_chunks = sum(int(d.get("chunk_count", 0)) for d in docs)
        except SupabaseVectorStoreError as exc:
            schema_ready = False
            schema_error = str(exc)

        payload: dict[str, Any] = {
            "ok": schema_ready,
            "backend": self.indexer.backend,
            "mode": "supabase-pgvector",
            "pgvector": True,
            "schemaReady": schema_ready,
            "supabaseUrl": self.supabase_url,
            "totalChunks": total_chunks,
            "totalDocuments": total_docs,
            "faissAvailable": False,
            "embeddingModel": self.embedder.info()["backend"],
            "memoryMb": _process_memory_mb(),
            "device": "cpu",
        }
        if schema_error:
            payload["detail"] = schema_error
        return payload
