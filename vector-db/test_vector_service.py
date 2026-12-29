"""Verification suite for the standalone Ziv Think Vector Database microservice."""
from __future__ import annotations

import os
import sys
import tempfile

_TEMP_DIR = tempfile.TemporaryDirectory(prefix="ziv_db_test_")
os.environ["VECTOR_INDEX_DIR"] = _TEMP_DIR.name
os.environ["VECTOR_DB_API_KEY"] = "test-db-secret"
os.environ["VECTOR_USE_TRANSFORMER"] = "false"

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from fastapi.testclient import TestClient

from app.main import app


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

        print(f"\n=== Vector DB Service Summary: {passed} passed, {failed} failed ===")
        return 0 if failed == 0 else 1
    finally:
        _TEMP_DIR.cleanup()


if __name__ == "__main__":
    raise SystemExit(main())
