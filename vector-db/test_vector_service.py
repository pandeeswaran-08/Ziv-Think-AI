"""Verification suite for the standalone Ziv Think Vector Database microservice (Local + Supabase pgvector)."""
from __future__ import annotations

import json
import os
import sys
import tempfile
from urllib.parse import parse_qs

import httpx
import numpy as np

_TEMP_DIR = tempfile.TemporaryDirectory(prefix="ziv_db_test_")
os.environ["VECTOR_INDEX_DIR"] = _TEMP_DIR.name
os.environ["VECTOR_DB_API_KEY"] = "test-db-secret"
os.environ["VECTOR_USE_TRANSFORMER"] = "false"
os.environ["VECTOR_STORAGE_BACKEND"] = "local"

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from fastapi.testclient import TestClient

from app.main import app
from app.vector_db.supabase_store import SupabaseVectorStore


def _make_mock_supabase_client(schema_ready: list[bool]) -> httpx.Client:
    docs: dict[str, dict] = {}
    chunks: dict[str, dict] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        if not schema_ready[0]:
            return httpx.Response(
                404,
                json={"code": "PGRST205", "message": "Could not find the table 'public.ziv_documents' in the schema cache"},
            )

        path = request.url.path
        raw_query = request.url.query.decode("utf-8") if isinstance(request.url.query, (bytes, bytearray)) else str(request.url.query)
        qs = parse_qs(raw_query)
        method = request.method.upper()
        body = json.loads(request.content.decode("utf-8")) if request.content else None

        if path == "/rest/v1/ziv_documents":
            if method == "GET":
                ch_filter = qs.get("content_hash", [None])[0]
                if ch_filter and ch_filter.startswith("eq."):
                    target = ch_filter[3:]
                    matched = [d for d in docs.values() if d["content_hash"] == target]
                    return httpx.Response(200, json=matched)
                return httpx.Response(200, json=list(docs.values()))
            if method == "POST":
                rows = body if isinstance(body, list) else [body]
                for row in rows:
                    docs[row["document_id"]] = row
                return httpx.Response(201, json=rows)
            if method == "DELETE":
                doc_filter = qs.get("document_id", [None])[0]
                removed = []
                if doc_filter and doc_filter.startswith("eq."):
                    tid = doc_filter[3:]
                    if tid in docs:
                        removed.append(docs.pop(tid))
                    for cid in [k for k, v in chunks.items() if v["document_id"] == tid]:
                        chunks.pop(cid, None)
                elif doc_filter == "neq.__none__":
                    removed = list(docs.values())
                    docs.clear()
                    chunks.clear()
                return httpx.Response(200, json=removed)

        if path == "/rest/v1/ziv_chunks":
            if method == "GET":
                doc_filter = qs.get("document_id", [None])[0]
                rows = list(chunks.values())
                if doc_filter and doc_filter.startswith("eq."):
                    tid = doc_filter[3:]
                    rows = [r for r in rows if r["document_id"] == tid]
                return httpx.Response(200, json=rows, headers={"content-range": f"0-0/{len(rows)}"})
            if method == "POST":
                rows = body if isinstance(body, list) else [body]
                for row in rows:
                    chunks[row["chunk_id"]] = row
                return httpx.Response(201, json=rows)

        if path == "/rest/v1/rpc/match_ziv_chunks":
            qvec = np.asarray(json.loads(body["query_embedding"]), dtype=np.float32)
            metric = body.get("metric", "cosine")
            f_src = body.get("filter_source_type")
            f_doc = body.get("filter_document_id")
            scored = []
            for row in chunks.values():
                if f_src and row.get("source_type") != f_src:
                    continue
                if f_doc and row.get("document_id") != f_doc:
                    continue
                cvec = np.asarray(json.loads(row["embedding"]), dtype=np.float32)
                if metric == "l2":
                    score = float(np.linalg.norm(cvec - qvec))
                else:
                    score = float(np.dot(cvec, qvec))
                scored.append({**row, "score": score})
            scored.sort(key=lambda r: r["score"], reverse=(metric != "l2"))
            return httpx.Response(200, json=scored[: int(body.get("match_count", 5))])

        return httpx.Response(404, json={"message": f"Unhandled mock path {path}"})

    return httpx.Client(base_url="https://mock.supabase.co", transport=httpx.MockTransport(handler))


def main() -> int:
    passed = 0
    failed = 0
    headers = {"X-API-Key": "test-db-secret"}

    def check(name: str, ok: bool, detail: str = "") -> None:
        nonlocal passed, failed
        print(f"[{'PASS' if ok else 'FAIL'}] {name}" + (f" -> {detail}" if detail else ""))
        if ok:
            passed += 1
        else:
            failed += 1

    try:
        with TestClient(app) as client:
            h = client.get("/health")
            check(
                "1. GET /health",
                h.status_code == 200 and h.json().get("ok") is True,
                f"backend={h.json().get('backend')}",
            )

            unauth = client.get("/stats")
            check("2. API key auth guard", unauth.status_code == 401, f"status={unauth.status_code}")

            r = client.post(
                "/add-pages",
                headers=headers,
                json={
                    "documentId": "svc_smoke_doc",
                    "title": "Split DB Guide",
                    "pages": [
                        {"pageNumber": 1, "text": "Standalone vector database microservice runs on port 8001."},
                        {"pageNumber": 3, "text": "Supports persistent backups and bilingual Tamil தமிழ் queries."},
                    ],
                },
            )
            check(
                "3. POST /add-pages",
                r.status_code == 200 and r.json().get("page_count") == 2,
                f"chunks={r.json().get('chunk_count')}",
            )

            sr = client.post(
                "/search",
                headers=headers,
                json={"query": "persistent backups தமிழ்", "topK": 2},
            )
            hits = sr.json().get("results", []) if sr.status_code == 200 else []
            check(
                "4. POST /search",
                sr.status_code == 200 and bool(hits) and hits[0]["page_number"] == 3,
                f"hits={len(hits)}",
            )

            bak = client.post("/backup", headers=headers, json={"label": "smoke"})
            bak_name = bak.json().get("backupName", "") if bak.status_code == 200 else ""
            check("5. POST /backup", bak.status_code == 200 and bool(bak_name), f"backup={bak_name}")

            upd = client.post(
                "/update",
                headers=headers,
                json={
                    "documentId": "svc_smoke_doc",
                    "title": "Split DB Guide v2",
                    "text": "Updated standalone vector database content.",
                },
            )
            check(
                "6. POST /update",
                upd.status_code == 200 and upd.json().get("updated") is True,
                f"chunks={upd.json().get('chunk_count')}",
            )

            rst = client.post("/restore", headers=headers, json={"backupName": bak_name})
            check(
                "7. POST /restore",
                rst.status_code == 200 and rst.json().get("totalChunks") == 2,
                f"restoredChunks={rst.json().get('totalChunks')}",
            )

            st = client.get("/stats", headers=headers)
            check(
                "8. GET /stats",
                st.status_code == 200 and st.json().get("mode") == "local" and st.json().get("totalDocuments") == 1,
                f"docs={st.json().get('totalDocuments')}",
            )

            dl = client.delete("/delete/svc_smoke_doc", headers=headers)
            check("9. DELETE /delete/{id}", dl.status_code == 200 and dl.json().get("removed") is True, "cleaned up")

        # Supabase pgvector adapter checks (mocked PostgREST + RPC transport)
        schema_ready = [False]
        mock_http = _make_mock_supabase_client(schema_ready)
        supa = SupabaseVectorStore(
            supabase_url="https://mock.supabase.co",
            supabase_key="mock-service-key",
            index_dir=_TEMP_DIR.name,
            http_client=mock_http,
        )
        try:
            h_missing = supa.health()
            check(
                "10. Supabase health detects uninitialized SQL schema",
                h_missing["ok"] is False and h_missing["schemaReady"] is False and "supabase_schema.sql" in h_missing["detail"],
            )

            schema_ready[0] = True
            h_ready = supa.health()
            check("11. Supabase health ready -> mode=supabase-pgvector", h_ready["ok"] is True and h_ready["backend"] == "supabase-pgvector")

            s_add = supa.add_pages(
                title="Cloud pgvector Guide",
                document_id="supa_doc_1",
                pages=[
                    (1, "Ziv Think stores 384-d embeddings persistently in Postgres pgvector.", {"lang": "en"}),
                    (2, "தமிழ் ஆவண தேடல் Cloud pgvector மூலம் சேமிக்கப்படுகிறது.", {"lang": "ta"}),
                ],
            )
            check("12. Supabase add_pages stores docs & chunks", s_add["status"] == "indexed" and s_add["chunk_count"] == 2)

            s_dup = supa.add(title="Dup Copy", text="Ziv Think stores 384-d embeddings persistently in Postgres pgvector.\n\nதமிழ் ஆவண தேடல் Cloud pgvector மூலம் சேமிக்கப்படுகிறது.")
            check("13. Supabase duplicate hash detection", s_dup["status"] == "duplicate" and s_dup["document_id"] == "supa_doc_1")

            s_hits = supa.search("தமிழ் ஆவண தேடல் pgvector", top_k=2, metric="cosine")
            check("14. Supabase RPC match_ziv_chunks cosine search", bool(s_hits) and s_hits[0]["page_number"] == 2, f"score={s_hits[0]['score']}")

            s_bak = supa.backup(label="supa")
            s_upd = supa.update(document_id="supa_doc_1", title="Cloud pgvector v2", text="Single updated chunk.")
            check("15. Supabase update replaces chunks cleanly", s_upd["updated"] is True and supa.stats()["totalChunks"] == 1)

            s_rst = supa.restore(s_bak["backupName"])
            check("16. Supabase snapshot backup & restore", s_rst is True and supa.stats()["totalChunks"] == 2)

            s_del = supa.delete("supa_doc_1")
            check("17. Supabase delete cascades document + chunks", s_del is True and supa.stats()["totalChunks"] == 0)
        finally:
            mock_http.close()

        print(f"\n=== Vector DB Service Summary: {passed} passed, {failed} failed ===")
        return 0 if failed == 0 else 1
    finally:
        _TEMP_DIR.cleanup()


if __name__ == "__main__":
    raise SystemExit(main())
