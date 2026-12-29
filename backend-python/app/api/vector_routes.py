from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile
from pydantic import BaseModel, ConfigDict, Field

from app.api.auth import require_api_key_if_configured
from app.rag import ingest_uploaded_file, remove_indexed_document
from app.rag.document_loader import MAX_UPLOAD_BYTES, SUPPORTED_EXTENSIONS
from app.vector_db.vector_store import vector_store

router = APIRouter(prefix="/api/vector", tags=["Vector DB"])


class _VecBase(BaseModel):
    model_config = ConfigDict(populate_by_name=True)


class VectorAddRequest(_VecBase):
    title: str = Field(min_length=1, max_length=180)
    text: str = Field(min_length=1, max_length=100_000)
    document_id: str | None = Field(default=None, alias="documentId", max_length=120)
    source_type: Literal["upload", "web", "wikipedia"] = Field(default="upload", alias="sourceType")
    source_url: str | None = Field(default=None, alias="sourceUrl", max_length=2048)
    page_number: int = Field(default=1, ge=1, alias="pageNumber")
    metadata: dict[str, Any] | None = None
    allow_duplicate: bool = Field(default=False, alias="allowDuplicate")


class VectorUpdateRequest(_VecBase):
    document_id: str = Field(min_length=1, alias="documentId", max_length=120)
    title: str = Field(min_length=1, max_length=180)
    text: str = Field(min_length=1, max_length=100_000)
    source_type: Literal["upload", "web", "wikipedia"] = Field(default="upload", alias="sourceType")
    source_url: str | None = Field(default=None, alias="sourceUrl", max_length=2048)
    page_number: int = Field(default=1, ge=1, alias="pageNumber")
    metadata: dict[str, Any] | None = None


class VectorSearchRequest(_VecBase):
    query: str = Field(min_length=1, max_length=4_000)
    top_k: int = Field(default=5, ge=1, le=20, alias="topK")
    metric: Literal["cosine", "ip", "l2"] = "cosine"
    min_score: float | None = Field(default=None, alias="minScore")
    source_type: str | None = Field(default=None, alias="sourceType")
    document_id: str | None = Field(default=None, alias="documentId")
    dedupe: bool = True


class VectorBackupRequest(_VecBase):
    label: str | None = Field(default=None, max_length=64)


class VectorRestoreRequest(_VecBase):
    backup_name: str = Field(min_length=1, max_length=120, alias="backupName")


@router.post("/add")
async def api_vector_add(body: VectorAddRequest, request: Request) -> dict[str, Any]:
    require_api_key_if_configured(request)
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


@router.post("/upload")
async def api_vector_upload(
    request: Request,
    file: UploadFile = File(...),
    document_id: str | None = Form(default=None),
    allow_duplicate: bool = Form(default=False),
) -> dict[str, Any]:
    require_api_key_if_configured(request)
    filename = (file.filename or "document.txt").replace("\\", "/").split("/")[-1].strip()
    if not filename:
        raise HTTPException(status_code=400, detail="Filename cannot be empty.")

    data = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Uploaded file exceeds 15 MB limit.")

    try:
        result = ingest_uploaded_file(
            filename=filename,
            data=data,
            doc_id=document_id,
            source_type="upload",
            allow_duplicate=allow_duplicate,
        )
        return {
            "status": result.get("vectorStatus", "indexed"),
            "document_id": result["id"],
            "filename": result["title"],
            "chunk_count": result["chunkCount"],
            "page_count": result.get("pageCount", 1),
            "preview": result.get("preview", ""),
            "supportedFormats": sorted(SUPPORTED_EXTENSIONS),
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/search")
async def api_vector_search(body: VectorSearchRequest, request: Request) -> dict[str, Any]:
    require_api_key_if_configured(request)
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


@router.post("/update")
async def api_vector_update(body: VectorUpdateRequest, request: Request) -> dict[str, Any]:
    require_api_key_if_configured(request)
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


@router.delete("/delete/{document_id}")
async def api_vector_delete(document_id: str, request: Request) -> dict[str, Any]:
    require_api_key_if_configured(request)
    removed = remove_indexed_document(document_id)
    return {"document_id": document_id, "removed": removed}


@router.post("/reindex")
async def api_vector_reindex(request: Request) -> dict[str, Any]:
    require_api_key_if_configured(request)
    return vector_store.reindex()


@router.get("/documents")
async def api_vector_documents() -> dict[str, Any]:
    docs = vector_store.list_documents()
    return {"count": len(docs), "documents": docs}


@router.get("/stats")
async def api_vector_stats() -> dict[str, Any]:
    return vector_store.stats()


@router.get("/health")
async def api_vector_health() -> dict[str, Any]:
    return vector_store.health()


@router.post("/backup")
async def api_vector_backup(request: Request, body: VectorBackupRequest | None = None) -> dict[str, Any]:
    require_api_key_if_configured(request)
    try:
        return vector_store.backup(label=body.label if body else None)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/restore")
async def api_vector_restore(body: VectorRestoreRequest, request: Request) -> dict[str, Any]:
    require_api_key_if_configured(request)
    ok = vector_store.restore(body.backup_name)
    if not ok:
        raise HTTPException(status_code=404, detail=f"Backup '{body.backup_name}' not found.")
    return {
        "restored": True,
        "backupName": body.backup_name,
        "totalDocuments": len(vector_store.list_documents()),
        "totalChunks": vector_store.indexer.ntotal,
    }


@router.post("/clear")
async def api_vector_clear(request: Request) -> dict[str, Any]:
    require_api_key_if_configured(request)
    return vector_store.clear()
