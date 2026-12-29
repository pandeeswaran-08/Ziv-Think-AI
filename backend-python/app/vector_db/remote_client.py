from __future__ import annotations

from typing import Any

import httpx

from app.vector_db.index_manager import MetricType


class RemoteVectorStoreError(RuntimeError):
    """Raised when the remote Vector DB service fails or is unreachable."""


class _RemoteIndexerView:
    """Lightweight attribute proxy matching IndexManager.backend / ntotal."""

    def __init__(self, store: "RemoteVectorStore") -> None:
        self._store = store

    @property
    def backend(self) -> str:
        return self._store._cached_backend

    @property
    def ntotal(self) -> int:
        try:
            info = self._store.health()
            return int(info.get("totalChunks", 0))
        except Exception:
            return 0


class RemoteVectorStore:
    """HTTP client adapter delegating Vector DB operations to standalone vector-db service."""

    def __init__(
        self,
        base_url: str,
        api_key: str | None = None,
        timeout: float = 20.0,
        http_client: httpx.Client | None = None,
    ) -> None:
        normalized = base_url.strip().rstrip("/")
        if normalized and not normalized.startswith(("http://", "https://")):
            normalized = f"https://{normalized}"
        self.base_url = normalized
        self.api_key = api_key
        self.timeout = timeout
        self._cached_backend = "remote-vector-db"
        self.indexer = _RemoteIndexerView(self)
        headers: dict[str, str] = {"Content-Type": "application/json"}
        if api_key:
            headers["X-API-Key"] = api_key
        self._headers = headers
        self._owns_client = http_client is None
        self._client = http_client or httpx.Client(base_url=self.base_url, headers=headers, timeout=timeout)

    def close(self) -> None:
        if self._owns_client:
            self._client.close()

    def _request(
        self,
        method: str,
        path: str,
        json_body: dict[str, Any] | None = None,
        allow_404: bool = False,
    ) -> dict[str, Any]:
        try:
            kwargs: dict[str, Any] = {}
            if json_body is not None:
                kwargs["json"] = json_body
            if not self._owns_client:
                kwargs["headers"] = self._headers
            res = self._client.request(method, path, **kwargs)
        except httpx.HTTPError as exc:
            raise RemoteVectorStoreError(f"Vector DB service unreachable at {self.base_url}: {exc}") from exc

        data = res.json() if res.content else {}
        if allow_404 and res.status_code == 404:
            return {}
        if res.status_code == 400:
            raise ValueError(data.get("detail") or "Invalid Vector DB request.")
        if res.status_code >= 400:
            raise RemoteVectorStoreError(data.get("detail") or f"Vector DB error ({res.status_code}).")
        if isinstance(data, dict) and data.get("backend"):
            self._cached_backend = str(data["backend"])
        return data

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
        del persist
        return self._request(
            "POST",
            "/add",
            {
                "title": title,
                "text": text,
                "documentId": document_id,
                "sourceType": source_type,
                "sourceUrl": source_url,
                "pageNumber": page_number,
                "metadata": extra_metadata,
                "allowDuplicate": allow_duplicate,
            },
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
        return self._request(
            "POST",
            "/add-pages",
            {
                "title": title,
                "pages": [
                    {"pageNumber": p_num, "text": txt, "metadata": meta}
                    for p_num, txt, meta in pages
                ],
                "documentId": document_id,
                "sourceType": source_type,
                "sourceUrl": source_url,
                "allowDuplicate": allow_duplicate,
            },
        )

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
        return self._request(
            "POST",
            "/update",
            {
                "documentId": document_id,
                "title": title,
                "text": text,
                "sourceType": source_type,
                "sourceUrl": source_url,
                "pageNumber": page_number,
                "metadata": extra_metadata,
            },
        )

    def delete(self, document_id: str) -> bool:
        res = self._request("DELETE", f"/delete/{document_id}")
        return bool(res.get("removed", False))

    def reindex(self) -> dict[str, Any]:
        return self._request("POST", "/reindex")

    def clear(self) -> dict[str, Any]:
        return self._request("POST", "/clear")

    def backup(self, label: str | None = None) -> dict[str, Any]:
        return self._request("POST", "/backup", {"label": label})

    def restore(self, backup_name: str) -> bool:
        res = self._request("POST", "/restore", {"backupName": backup_name}, allow_404=True)
        return bool(res.get("restored", False))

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
        res = self._request(
            "POST",
            "/search",
            {
                "query": query,
                "topK": top_k,
                "metric": metric,
                "minScore": min_score,
                "sourceType": source_type,
                "documentId": document_id,
                "dedupe": dedupe,
            },
        )
        return list(res.get("results") or [])

    def list_documents(self) -> list[dict[str, Any]]:
        res = self._request("GET", "/documents")
        return list(res.get("documents") or [])

    def stats(self) -> dict[str, Any]:
        data = self._request("GET", "/stats")
        data["mode"] = "remote"
        data["remoteUrl"] = self.base_url
        return data

    def health(self) -> dict[str, Any]:
        data = self._request("GET", "/health")
        data["mode"] = "remote"
        data["remoteUrl"] = self.base_url
        return data
