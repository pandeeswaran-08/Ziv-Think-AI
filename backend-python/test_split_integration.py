"""End-to-end integration tests for split Backend (ziv-think-api) <-> Vector DB (ziv-think-db) mode."""
from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

import httpx
from fastapi.testclient import TestClient

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend-python"
VECTOR_DB_DIR = ROOT_DIR / "vector-db"

_DB_TMP = tempfile.TemporaryDirectory(prefix="ziv_split_db_")
_API_TMP = tempfile.TemporaryDirectory(prefix="ziv_split_api_")


def _load_vector_db_app():
    os.environ["VECTOR_INDEX_DIR"] = _DB_TMP.name
    os.environ["VECTOR_DB_API_KEY"] = "split-test-secret"
    os.environ["VECTOR_USE_TRANSFORMER"] = "false"

    sys.path.insert(0, str(VECTOR_DB_DIR))
    try:
        from app.main import app as db_app  # type: ignore

        return db_app
    finally:
        if sys.path[0] == str(VECTOR_DB_DIR):
            sys.path.pop(0)
        for name in list(sys.modules):
            if name == "app" or name.startswith("app."):
                sys.modules.pop(name, None)


def _load_backend_modules():
    os.environ["VECTOR_DB_URL"] = "http://ziv-think-db.local"
    os.environ["VECTOR_DB_API_KEY"] = "split-test-secret"
    os.environ["VECTOR_INDEX_DIR"] = _API_TMP.name
    os.environ["VECTOR_USE_TRANSFORMER"] = "false"

    sys.path.insert(0, str(BACKEND_DIR))
    import app.main as backend_main  # type: ignore
    import app.vector_db.vector_store as vs_mod  # type: ignore
    from app.rag import LoadedPage, RagStore  # type: ignore
    from app.rag.hybrid_retriever import hybrid_retrieve  # type: ignore
    from app.vector_db.remote_client import RemoteVectorStore, RemoteVectorStoreError  # type: ignore

    return backend_main, vs_mod, LoadedPage, RagStore, hybrid_retrieve, RemoteVectorStore, RemoteVectorStoreError


def main() -> int:
    passed = 0
    failed = 0

    def check(name: str, ok: bool, detail: str = "") -> None:
        nonlocal passed, failed
        print(f"[{'PASS' if ok else 'FAIL'}] {name}" + (f" -> {detail}" if detail else ""))
        if ok:
            passed += 1
        else:
            failed += 1

    try:
        db_app = _load_vector_db_app()
        backend_main, vs_mod, LoadedPage, RagStore, hybrid_retrieve, RemoteVectorStore, RemoteVectorStoreError = (
            _load_backend_modules()
        )

        is_remote = isinstance(vs_mod.vector_store, RemoteVectorStore)
        check("1. build_vector_store() selects RemoteVectorStore", is_remote, f"url={vs_mod.vector_store.base_url}")

        with TestClient(db_app) as db_client:
            # Inject the in-process TestClient into RemoteVectorStore so calls hit real vector-db routes
            vs_mod.vector_store._client.close()
            vs_mod.vector_store._client = db_client
            vs_mod.vector_store._owns_client = False

            bad_store = RemoteVectorStore(
                base_url="http://ziv-think-db.local",
                api_key="wrong-key",
                http_client=db_client,
            )
            bad_rejected = False
            try:
                bad_store.stats()
            except RemoteVectorStoreError as exc:
                bad_rejected = "401" in str(exc) or "key" in str(exc).lower()
            check("2. API key mismatch rejected with RemoteVectorStoreError", bad_rejected)

            with TestClient(backend_main.app) as api_client:
                h = api_client.get("/api/vector/health")
                hj = h.json() if h.status_code == 200 else {}
                check(
                    "3. GET /api/vector/health reports remote mode",
                    h.status_code == 200 and hj.get("mode") == "remote" and hj.get("remoteUrl") == "http://ziv-think-db.local",
                    f"backend={hj.get('backend')}",
                )

                add_res = api_client.post(
                    "/api/vector/add",
                    json={
                        "documentId": "split_doc_1",
                        "title": "Render Split Architecture",
                        "text": "Ziv Think splits ziv-think-api and ziv-think-db into independent Render services.",
                        "sourceType": "upload",
                        "pageNumber": 2,
                    },
                )
                check(
                    "4. POST /api/vector/add proxies to ziv-think-db",
                    add_res.status_code == 200 and add_res.json().get("chunk_count", 0) >= 1,
                    f"status={add_res.status_code}",
                )

                dup_res = api_client.post(
                    "/api/vector/add",
                    json={
                        "title": "Render Split Architecture Copy",
                        "text": "Ziv Think splits ziv-think-api and ziv-think-db into independent Render services.",
                    },
                )
                dup_j = dup_res.json() if dup_res.status_code == 200 else {}
                check(
                    "5. Duplicate detection returns duplicate status without duplicating",
                    dup_res.status_code == 200 and dup_j.get("status") == "duplicate" and dup_j.get("document_id") == "split_doc_1",
                    f"status={dup_j.get('status')}",
                )

                sr = api_client.post(
                    "/api/vector/search",
                    json={"query": "independent Render services", "topK": 3, "metric": "cosine"},
                )
                hits = sr.json().get("results", []) if sr.status_code == 200 else []
                check(
                    "6. POST /api/vector/search retrieves remote chunk",
                    sr.status_code == 200 and bool(hits) and hits[0]["document_id"] == "split_doc_1",
                    f"hits={len(hits)}",
                )

                bak = api_client.post("/api/vector/backup", json={"label": "split-bak"})
                bak_name = bak.json().get("backupName", "") if bak.status_code == 200 else ""
                check("7. POST /api/vector/backup creates remote snapshot", bak.status_code == 200 and bool(bak_name), bak_name)

                upd = api_client.post(
                    "/api/vector/update",
                    json={
                        "documentId": "split_doc_1",
                        "title": "Render Split Architecture v2",
                        "text": "Updated split microservice notes with verified persistence.",
                    },
                )
                check("8. POST /api/vector/update replaces remote chunks", upd.status_code == 200 and upd.json().get("updated") is True)

                miss_rst = api_client.post("/api/vector/restore", json={"backupName": "does-not-exist"})
                check("9. Missing remote backup returns HTTP 404 (not 502)", miss_rst.status_code == 404)

                rst = api_client.post("/api/vector/restore", json={"backupName": bak_name})
                check("10. Valid remote backup restores cleanly", rst.status_code == 200 and rst.json().get("restored") is True)

                # Test Hybrid RAG over RemoteVectorStore
                rag = RagStore()
                rag.ingest_pages(
                    title="Tamil Split RAG Note",
                    pages=[LoadedPage(page_number=5, text="செயற்கை நுண்ணறிவு RAG pipeline connects ziv-think-api to ziv-think-db.", metadata={"source": "test"})],
                    doc_id="split_rag_doc",
                )
                rag_hits = hybrid_retrieve(
                    query="ziv-think-db Tamil செயற்கை",
                    docs=[],
                    token_lists=[],
                    top_k=3,
                    store=vs_mod.vector_store,
                )
                check(
                    "11. Hybrid RAG retrieves through RemoteVectorStore",
                    bool(rag_hits) and any(d.metadata.get("doc_id") == "split_rag_doc" and d.metadata.get("page_number") == 5 for d, _ in rag_hits),
                    f"hits={len(rag_hits)}",
                )

                up = api_client.post(
                    "/api/vector/upload",
                    files={"file": ("split_upload.txt", b"Uploaded text file processed by backend and stored remotely.", "text/plain")},
                )
                up_id = up.json().get("document_id") if up.status_code == 200 else None
                check("12. POST /api/vector/upload indexes file into ziv-think-db", up.status_code == 200 and bool(up_id), f"doc={up_id}")

                st = api_client.get("/api/vector/stats")
                stj = st.json() if st.status_code == 200 else {}
                check(
                    "13. GET /api/vector/stats reflects remote docs",
                    st.status_code == 200 and stj.get("mode") == "remote" and stj.get("totalDocuments") == 3,
                    f"docs={stj.get('totalDocuments')}",
                )

                dl = api_client.delete(f"/api/vector/delete/{up_id}")
                dlj = dl.json() if dl.status_code == 200 else {}
                check(
                    "14. DELETE /api/vector/delete/{id} removes remote doc",
                    dl.status_code == 200 and dlj.get("removed") is True,
                    f"doc={up_id}",
                )

                clr = api_client.post("/api/vector/clear")
                st_after = api_client.get("/api/vector/stats").json()
                check(
                    "15. POST /api/vector/clear empties remote index",
                    clr.status_code == 200 and st_after.get("totalDocuments") == 0 and st_after.get("totalChunks") == 0,
                    f"docs={st_after.get('totalDocuments')} chunks={st_after.get('totalChunks')}",
                )

                # Simulate offline ziv-think-db -> 502 Bad Gateway
                class _DownClient:
                    def request(self, *args, **kwargs):
                        raise httpx.ConnectError("Connection refused (simulated)")

                vs_mod.vector_store._client = _DownClient()  # type: ignore[assignment]
                down_res = api_client.get("/api/vector/health")
                check(
                    "16. Offline ziv-think-db maps cleanly to HTTP 502",
                    down_res.status_code == 502 and "detail" in down_res.json(),
                    f"status={down_res.status_code}",
                )

        print(f"\n=== Split Integration Summary: {passed} passed, {failed} failed ===")
        return 0 if failed == 0 else 1
    finally:
        _DB_TMP.cleanup()
        _API_TMP.cleanup()


if __name__ == "__main__":
    raise SystemExit(main())
