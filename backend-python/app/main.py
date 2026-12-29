from __future__ import annotations

import json
import logging
import time
from collections.abc import AsyncIterator
from typing import Any

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse

from app.api.auth import require_api_key_if_configured
from app.api.nlp_routes import router as nlp_router
from app.api.vector_routes import router as vector_router
from app.config import settings
from app.graph import run_agentic_rag
from app.llm import build_chat_model, build_langchain_messages, stream_langchain_chat
from app.prompts import EXPLORE_ARTICLES, MODEL_OPTIONS, build_system_instruction
from app.rag import (
    ingest_document,
    list_indexed_documents,
    remove_indexed_document,
    scrape_and_index_url,
)
from app.schemas import (
    ChatStreamRequest,
    ExploreArticleOut,
    ModelOptionOut,
    RagIngestRequest,
    RagQueryRequest,
    ScrapeRequest,
)
from app.scraper import search_wikipedia
from app.vector_db.remote_client import RemoteVectorStoreError

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("ziv-think-python")

app = FastAPI(
    title="Ziv Think Python API",
    version="2.0.0",
    description="FastAPI + LangChain + LangGraph + Web Scraping backend for Ziv Think.",
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_origin_regex=settings.allowed_origin_regex,
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Accept", "Authorization", "X-API-Key"],
)

app.include_router(nlp_router)
app.include_router(vector_router)


@app.exception_handler(RemoteVectorStoreError)
async def _handle_remote_vector_error(_: Request, exc: RemoteVectorStoreError) -> JSONResponse:
    return JSONResponse(status_code=502, content={"detail": str(exc)})


_require_api_key_if_configured = require_api_key_if_configured


def _sse_event(event_name: str, payload: dict[str, Any]) -> str:
    return f"event: {event_name}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


@app.get("/")
async def root() -> dict[str, Any]:
    return {
        "ok": True,
        "service": "ziv-think-python",
        "version": "2.0.0",
        "docs": "/docs",
        "health": "/api/health",
        "vectorHealth": "/api/vector/health",
    }


@app.get("/api/health")
async def health() -> dict[str, Any]:
    return {
        "ok": True,
        "service": "ziv-think-python",
        "stack": ["fastapi", "langchain", "langgraph", "beautifulsoup4", "bm25", "nlp-lite", "vector-db"],
        "env": settings.env,
    }


@app.get("/api/providers")
async def providers() -> dict[str, bool]:
    return {
        "geminiConfigured": bool(settings.gemini_api_key()),
        "groqConfigured": bool(settings.groq_api_key()),
        "voiceBotConfigured": bool(settings.voice_bot_api_key()),
        "authRequired": bool(settings.app_api_key()),
    }


@app.get("/api/models", response_model=list[ModelOptionOut])
async def list_models() -> list[ModelOptionOut]:
    return [ModelOptionOut(**item) for item in MODEL_OPTIONS]


@app.get("/api/explore", response_model=list[ExploreArticleOut])
async def get_explore_articles(
    category: str | None = Query(default=None, max_length=32),
    lang: str | None = Query(default=None, max_length=8),
    q: str | None = Query(default=None, max_length=120),
) -> list[ExploreArticleOut]:
    results = EXPLORE_ARTICLES
    if category and category != "All":
        results = [item for item in results if item["category"].lower() == category.lower()]
    if lang and lang.upper() in {"EN", "TA"}:
        results = [item for item in results if item["lang"] == lang.upper()]
    if q and q.strip():
        needle = q.strip().lower()
        results = [
            item
            for item in results
            if needle in item["title"].lower() or needle in item["summary"].lower()
        ]
    return [ExploreArticleOut(**item) for item in results]


@app.post("/api/scrape")
async def scrape_url(body: ScrapeRequest, request: Request) -> dict[str, Any]:
    _require_api_key_if_configured(request)
    try:
        return await scrape_and_index_url(body.url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("URL scrape failure")
        raise HTTPException(status_code=502, detail="Unable to scrape the target URL.") from exc


@app.get("/api/rag/wikipedia")
async def wikipedia_lookup(
    q: str = Query(min_length=1, max_length=160),
    lang: str = Query(default="en", max_length=4),
    limit: int = Query(default=2, ge=1, le=4),
) -> dict[str, Any]:
    resolved_lang = "ta" if lang.lower() == "ta" else "en"
    articles = await search_wikipedia(q, lang=resolved_lang, limit=limit)
    return {"articles": articles, "lang": resolved_lang}


@app.get("/api/rag/documents")
async def rag_documents() -> dict[str, Any]:
    return {"documents": list_indexed_documents()}


@app.post("/api/rag/ingest")
async def rag_ingest(body: RagIngestRequest, request: Request) -> dict[str, Any]:
    _require_api_key_if_configured(request)
    doc = ingest_document(
        doc_id=body.id,
        title=body.title,
        text=body.text,
        source_type=body.source_type,
        url=body.url,
    )
    return {"document": doc}


@app.delete("/api/rag/documents/{doc_id}")
async def rag_delete_document(doc_id: str, request: Request) -> dict[str, bool]:
    _require_api_key_if_configured(request)
    return {"removed": remove_indexed_document(doc_id)}


@app.post("/api/rag/query")
async def rag_query(body: RagQueryRequest, request: Request) -> dict[str, Any]:
    _require_api_key_if_configured(request)
    return await run_agentic_rag(
        query=body.query,
        tool=body.tool,
        language=body.language,
        enable_docs=body.enable_docs,
        enable_wikipedia=body.enable_wikipedia,
    )


@app.post("/api/chat/stream")
async def chat_stream(req: ChatStreamRequest, request: Request) -> StreamingResponse:
    _require_api_key_if_configured(request)

    if not req.message.strip() and not req.attachment:
        raise HTTPException(
            status_code=400,
            detail="Please enter a message or attach a file.",
        )

    model, error_msg = build_chat_model(provider=req.provider, voice_mode=req.voice_mode)
    if error_msg or model is None:
        raise HTTPException(status_code=503, detail=error_msg or "Model unavailable.")

    # Auto-index uploaded text attachments for LangChain RAG retrieval
    if req.attachment and req.attachment.text_content:
        ingest_document(
            title=req.attachment.name,
            text=req.attachment.text_content[:40_000],
            source_type="upload",
        )

    # Run LangGraph Agentic RAG (web scraping + docs + Wikipedia)
    rag_result: dict[str, Any] = {"contextBlock": "", "steps": [], "sources": []}
    if req.message.strip() and not req.voice_mode and req.document_rag:
        rag_result = await run_agentic_rag(
            query=req.message,
            tool=req.tool,
            language=req.language,
            enable_docs=True,
            enable_wikipedia=True,
        )

    system_instruction = build_system_instruction(req)
    if rag_result["contextBlock"]:
        system_instruction = f"{system_instruction}\n\n{rag_result['contextBlock']}"

    allow_multimodal = model.__class__.__name__ != "ChatGroq"
    try:
        lc_messages = build_langchain_messages(req, system_instruction, allow_multimodal=allow_multimodal)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    async def event_generator() -> AsyncIterator[str]:
        start_time = time.monotonic()
        streamed_chars = 0

        if rag_result["steps"]:
            yield _sse_event(
                "rag",
                {"steps": rag_result["steps"], "sources": rag_result["sources"]},
            )

        try:
            async for delta in stream_langchain_chat(model, lc_messages):
                if await request.is_disconnected():
                    break
                streamed_chars += len(delta)
                yield _sse_event("text", {"delta": delta})

            if not await request.is_disconnected():
                duration_sec = round(max(0.4, time.monotonic() - start_time), 1)
                yield _sse_event(
                    "done",
                    {
                        "durationSec": duration_sec,
                        "thoughtSummary": None,
                        "totalChars": streamed_chars,
                    },
                )
        except Exception as exc:
            logger.exception("LangChain streaming failure")
            lowered = str(exc).lower()
            if "403" in lowered or "permission_denied" in lowered or "api_key_invalid" in lowered:
                friendly = "Invalid or missing API key. Check backend-python/.env."
            elif "429" in lowered or "resource_exhausted" in lowered:
                friendly = "Rate limit reached. Please wait a moment and try again."
            else:
                friendly = f"Unable to generate a response right now: {exc}"
            yield _sse_event("error", {"error": friendly})

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream; charset=utf-8",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
