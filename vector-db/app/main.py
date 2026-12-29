from __future__ import annotations

import hmac
from typing import Any, Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from app.config import settings
from app.vector_db.supabase_store import SupabaseVectorStoreError
from app.vector_db.vector_store import vector_store

app = FastAPI(
    title="Ziv Think Vector Database Service",
    version="1.0.0",
    description="Standalone persistent Vector Database microservice (Supabase pgvector / FAISS / NumPy float32).",
    docs_url="/docs",
    redoc_url="/redoc",
)


@app.exception_handler(SupabaseVectorStoreError)
async def supabase_store_error_handler(_request: Request, exc: SupabaseVectorStoreError) -> JSONResponse:
    return JSONResponse(status_code=502, content={"detail": str(exc)})

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Accept", "Authorization", "X-API-Key"],
)


def _require_db_key(request: Request) -> None:
    expected = settings.api_key()
    if not expected:
        return
    auth = request.headers.get("authorization", "")
    provided = auth[7:].strip() if auth.lower().startswith("bearer ") else ""
    if not provided:
        provided = request.headers.get("x-api-key", "").strip()
    if not provided or not hmac.compare_digest(expected, provided):
        raise HTTPException(status_code=401, detail="Invalid or missing Vector DB API key.")


class _Base(BaseModel):
    model_config = ConfigDict(populate_by_name=True)


class AddRequest(_Base):
    title: str = Field(min_length=1, max_length=180)
    text: str = Field(min_length=1, max_length=100_000)
    document_id: str | None = Field(default=None, alias="documentId", max_length=120)
    source_type: Literal["upload", "web", "wikipedia"] = Field(default="upload", alias="sourceType")
    source_url: str | None = Field(default=None, alias="sourceUrl", max_length=2048)
    page_number: int = Field(default=1, ge=1, alias="pageNumber")
    metadata: dict[str, Any] | None = None
    allow_duplicate: bool = Field(default=False, alias="allowDuplicate")


class PageItem(_Base):
    page_number: int = Field(default=1, ge=1, alias="pageNumber")
    text: str = Field(min_length=1, max_length=100_000)
    metadata: dict[str, Any] | None = None


class AddPagesRequest(_Base):
    title: str = Field(min_length=1, max_length=180)
    pages: list[PageItem] = Field(min_length=1, max_length=200)
    document_id: str | None = Field(default=None, alias="documentId", max_length=120)
    source_type: Literal["upload", "web", "wikipedia"] = Field(default="upload", alias="sourceType")
    source_url: str | None = Field(default=None, alias="sourceUrl", max_length=2048)
    allow_duplicate: bool = Field(default=False, alias="allowDuplicate")


class UpdateRequest(_Base):
    document_id: str = Field(min_length=1, alias="documentId", max_length=120)
    title: str = Field(min_length=1, max_length=180)
    text: str = Field(min_length=1, max_length=100_000)
    source_type: Literal["upload", "web", "wikipedia"] = Field(default="upload", alias="sourceType")
    source_url: str | None = Field(default=None, alias="sourceUrl", max_length=2048)
    page_number: int = Field(default=1, ge=1, alias="pageNumber")
    metadata: dict[str, Any] | None = None


class SearchRequest(_Base):
    query: str = Field(min_length=1, max_length=4_000)
    top_k: int = Field(default=5, ge=1, le=20, alias="topK")
    metric: Literal["cosine", "ip", "l2"] = "cosine"
    min_score: float | None = Field(default=None, alias="minScore")
    source_type: str | None = Field(default=None, alias="sourceType")
    document_id: str | None = Field(default=None, alias="documentId")
    dedupe: bool = True


class BackupRequest(_Base):
    label: str | None = Field(default=None, max_length=64)


class RestoreRequest(_Base):
    backup_name: str = Field(min_length=1, max_length=120, alias="backupName")


@app.get("/")
async def root() -> dict[str, Any]:
    return {"ok": True, "service": "ziv-think-db", "health": "/health", "docs": "/docs"}


@app.get("/health")
async def health() -> dict[str, Any]:
    return vector_store.health()


@app.get("/stats")
async def stats(request: Request) -> dict[str, Any]:
    _require_db_key(request)
    return vector_store.stats()


@app.get("/documents")
async def documents(request: Request) -> dict[str, Any]:
    _require_db_key(request)
    docs = vector_store.list_documents()
    return {"count": len(docs), "documents": docs}


@app.post("/add")
async def add_doc(body: AddRequest, request: Request) -> dict[str, Any]:
    _require_db_key(request)
    try:
        return vector_store.add(
            title=body.title,
            text=body.text,
            document_id=body.document_id,
            source_type=body.source_type,
            source_url=body.source_url,
            page_number=body.page_number,
            extra_metadata=body.metadata,
            allow_duplicate=body.allow_duplicate,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/add-pages")
async def add_pages(body: AddPagesRequest, request: Request) -> dict[str, Any]:
    _require_db_key(request)
    try:
        tuples = [(p.page_number, p.text, p.metadata or {}) for p in body.pages]
        return vector_store.add_pages(
            title=body.title,
            pages=tuples,
            document_id=body.document_id,
            source_type=body.source_type,
            source_url=body.source_url,
            allow_duplicate=body.allow_duplicate,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/search")
async def search(body: SearchRequest, request: Request) -> dict[str, Any]:
    _require_db_key(request)
    hits = vector_store.search(
        query=body.query,
        top_k=body.top_k,
        metric=body.metric,
        min_score=body.min_score,
        source_type=body.source_type,
        document_id=body.document_id,
        dedupe=body.dedupe,
    )
    return {
        "query": body.query,
        "metric": body.metric,
        "count": len(hits),
        "backend": vector_store.indexer.backend,
        "results": hits,
    }


@app.post("/update")
async def update_doc(body: UpdateRequest, request: Request) -> dict[str, Any]:
    _require_db_key(request)
    try:
        return vector_store.update(
            document_id=body.document_id,
            title=body.title,
            text=body.text,
            source_type=body.source_type,
            source_url=body.source_url,
            page_number=body.page_number,
            extra_metadata=body.metadata,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.delete("/delete/{document_id}")
async def delete_doc(document_id: str, request: Request) -> dict[str, Any]:
    _require_db_key(request)
    removed = vector_store.delete(document_id)
    return {"document_id": document_id, "removed": removed}


@app.post("/reindex")
async def reindex(request: Request) -> dict[str, Any]:
    _require_db_key(request)
    return vector_store.reindex()


@app.post("/backup")
async def backup(request: Request, body: BackupRequest | None = None) -> dict[str, Any]:
    _require_db_key(request)
    try:
        return vector_store.backup(label=body.label if body else None)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/restore")
async def restore(body: RestoreRequest, request: Request) -> dict[str, Any]:
    _require_db_key(request)
    ok = vector_store.restore(body.backup_name)
    if not ok:
        raise HTTPException(status_code=404, detail=f"Backup '{body.backup_name}' not found.")
    return {
        "restored": True,
        "backupName": body.backup_name,
        "totalDocuments": len(vector_store.list_documents()),
        "totalChunks": vector_store.indexer.ntotal,
    }


@app.post("/clear")
async def clear(request: Request) -> dict[str, Any]:
    _require_db_key(request)
    return vector_store.clear()
