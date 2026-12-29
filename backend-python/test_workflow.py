"""End-to-end backend test workflow for Ziv Think (FastAPI + LangChain + LangGraph + Web Scraping).

Usage:
    backend-python\\.venv\\Scripts\\python.exe backend-python\\test_workflow.py
"""
from __future__ import annotations

import json
import sys
import httpx

BASE_URL = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else "http://127.0.0.1:8000"


def _step(name: str, ok: bool, detail: str = "") -> bool:
    status = "PASS" if ok else "FAIL"
    print(f"[{status}] {name}" + (f" -> {detail}" if detail else ""))
    return ok


def _parse_sse(raw: str) -> list[tuple[str, dict]]:
    events: list[tuple[str, dict]] = []
    for block in raw.split("\n\n"):
        event_name = "message"
        data_raw = ""
        for line in block.splitlines():
            if line.startswith("event:"):
                event_name = line[6:].strip()
            elif line.startswith("data:"):
                data_raw += line[5:].strip()
        if data_raw:
            try:
                events.append((event_name, json.loads(data_raw)))
            except json.JSONDecodeError:
                pass
    return events


def main() -> int:
    passed = 0
    failed = 0

    def record(name: str, ok: bool, detail: str = "") -> None:
        nonlocal passed, failed
        if _step(name, ok, detail):
            passed += 1
        else:
            failed += 1

    print(f"\n=== Ziv Think Backend Test Workflow ({BASE_URL}) ===\n")

    with httpx.Client(base_url=BASE_URL, timeout=30.0) as client:
        # 1. Health
        r = client.get("/api/health")
        body = r.json() if r.status_code == 200 else {}
        record(
            "1. GET /api/health",
            r.status_code == 200 and body.get("ok") is True,
            f"HTTP {r.status_code} stack={body.get('stack')}",
        )

        # 2. Providers
        r = client.get("/api/providers")
        prov = r.json() if r.status_code == 200 else {}
        record(
            "2. GET /api/providers",
            r.status_code == 200 and "groqConfigured" in prov and "geminiConfigured" in prov,
            json.dumps(prov),
        )

        # 3. Models
        r = client.get("/api/models")
        models = r.json() if r.status_code == 200 else []
        record(
            "3. GET /api/models",
            r.status_code == 200 and isinstance(models, list) and len(models) >= 1,
            f"{len(models)} models",
        )

        # 4. Explore feed (EN & TA)
        r = client.get("/api/explore", params={"lang": "TA"})
        ta_items = r.json() if r.status_code == 200 else []
        record(
            "4. GET /api/explore?lang=TA",
            r.status_code == 200 and len(ta_items) >= 1 and all(x.get("lang") == "TA" for x in ta_items),
            f"{len(ta_items)} Tamil item(s)",
        )

        # 5. RAG Ingest -> List -> LangGraph Query -> Delete
        r = client.post(
            "/api/rag/ingest",
            json={
                "title": "Workflow Test Doc",
                "text": "Ziv Think backend runs on FastAPI with LangChain, LangGraph, and BeautifulSoup4.",
                "sourceType": "upload",
            },
        )
        doc_id = (r.json().get("document") or {}).get("id") if r.status_code == 200 else None
        record("5a. POST /api/rag/ingest", r.status_code == 200 and bool(doc_id), f"id={doc_id}")

        r = client.get("/api/rag/documents")
        docs = r.json().get("documents", []) if r.status_code == 200 else []
        record(
            "5b. GET /api/rag/documents",
            r.status_code == 200 and any(d.get("id") == doc_id for d in docs),
            f"{len(docs)} doc(s) indexed",
        )

        r = client.post(
            "/api/rag/query",
            json={
                "query": "What stack does Ziv Think backend use?",
                "enableDocs": True,
                "enableWikipedia": False,
            },
        )
        rag = r.json() if r.status_code == 200 else {}
        record(
            "5c. POST /api/rag/query (LangGraph)",
            r.status_code == 200 and "Workflow Test Doc" in rag.get("contextBlock", ""),
            f"steps={len(rag.get('steps', []))} sources={len(rag.get('sources', []))}",
        )

        if doc_id:
            r = client.delete(f"/api/rag/documents/{doc_id}")
            removed = r.json().get("removed") if r.status_code == 200 else False
            record("5d. DELETE /api/rag/documents/{id}", r.status_code == 200 and removed is True, f"removed={removed}")

        # 6. Wikipedia lookup
        r = client.get("/api/rag/wikipedia", params={"q": "FastAPI", "lang": "en", "limit": 1})
        wiki = r.json() if r.status_code == 200 else {}
        record(
            "6. GET /api/rag/wikipedia",
            r.status_code == 200 and len(wiki.get("articles", [])) >= 1,
            f"articles={len(wiki.get('articles', []))}",
        )

        # 7. SSRF protection checks
        for idx, blocked_url in enumerate(["http://127.0.0.1:8000/api/health", "http://localhost:8000/api/health"], 1):
            r = client.post("/api/scrape", json={"url": blocked_url})
            record(
                f"7.{idx} SSRF block ({blocked_url})",
                r.status_code == 400,
                f"HTTP {r.status_code}",
            )

        # 8. Live public web scrape
        r = client.post("/api/scrape", json={"url": "https://example.com"})
        scraped = r.json() if r.status_code == 200 else {}
        record(
            "8. POST /api/scrape (https://example.com)",
            r.status_code == 200 and bool(scraped.get("title")),
            f"HTTP {r.status_code} title={scraped.get('title')!r}",
        )
        scraped_id = (scraped.get("indexedDoc") or {}).get("id")
        if scraped_id:
            client.delete(f"/api/rag/documents/{scraped_id}")

        # 9. Chat validation (empty message -> 400)
        r = client.post("/api/chat/stream", json={"message": "   "})
        record("9. POST /api/chat/stream (empty validation)", r.status_code == 400, f"HTTP {r.status_code}")

        # 10. Live Chatbot SSE stream (Groq openai/gpt-oss-20b)
        r = client.post(
            "/api/chat/stream",
            json={
                "message": "Reply in 5 words or fewer: Backend test passed!",
                "documentRag": False,
                "voiceMode": False,
            },
        )
        events = _parse_sse(r.text) if r.status_code == 200 else []
        full_text = "".join(d.get("delta", "") for ev, d in events if ev == "text").strip()
        done_ev = any(ev == "done" for ev, _ in events)
        err_ev = next((d.get("error") for ev, d in events if ev == "error"), None)
        record(
            "10. POST /api/chat/stream (Groq chatbot)",
            r.status_code == 200 and bool(full_text) and done_ev and not err_ev,
            f"text={full_text!r}" if not err_ev else f"error={err_ev}",
        )

        # 11. Live Voice Mode SSE stream (VOICE_BOT_API_KEY / Gemini)
        r = client.post(
            "/api/chat/stream",
            json={
                "message": "Say hi in one short sentence.",
                "documentRag": False,
                "voiceMode": True,
            },
        )
        events = _parse_sse(r.text) if r.status_code == 200 else []
        full_text = "".join(d.get("delta", "") for ev, d in events if ev == "text").strip()
        done_ev = any(ev == "done" for ev, _ in events)
        err_ev = next((d.get("error") for ev, d in events if ev == "error"), None)
        record(
            "11. POST /api/chat/stream (voiceMode)",
            r.status_code == 200 and bool(full_text) and done_ev and not err_ev,
            f"text={full_text!r}" if not err_ev else f"error={err_ev}",
        )

    print(f"\n=== Summary: {passed} passed, {failed} failed ===\n")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
