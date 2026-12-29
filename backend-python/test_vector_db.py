"""Comprehensive verification test suite for Ziv Think Local Vector DB & Hybrid RAG.

Usage:
    backend-python\\.venv\\Scripts\\python.exe backend-python\\test_vector_db.py
"""
from __future__ import annotations

import io
import os
import shutil
import sys
import tempfile
import zipfile
from pathlib import Path

import numpy as np
import psutil

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))


def _rss_mb() -> float:
    return psutil.Process(os.getpid()).memory_info().rss / (1024 * 1024)


def _make_sample_docx_bytes(paragraphs: list[str]) -> bytes:
    """Build a valid minimal DOCX archive in memory for stdlib DOCX loader verification."""
    body_xml = "".join(
        f"<w:p><w:r><w:t>{p}</w:t></w:r></w:p>" for p in paragraphs
    )
    doc_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        f"<w:body>{body_xml}</w:body></w:document>"
    )
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("word/document.xml", doc_xml.encode("utf-8"))
    return buf.getvalue()


def main() -> int:
    ram_start = _rss_mb()
    passed = 0
    failed = 0

    def check(name: str, ok: bool, detail: str = "") -> None:
        nonlocal passed, failed
        status = "PASS" if ok else "FAIL"
        print(f"[{status}] {name}" + (f" -> {detail}" if detail else ""))
        if ok:
            passed += 1
        else:
            failed += 1

    tmp_dir = Path(tempfile.mkdtemp(prefix="ziv_vec_test_"))
    try:
        from fastapi.testclient import TestClient

        from app.main import app
        from app.rag import rag_store
        from app.rag.document_loader import load_document_bytes
        from app.rag.rag_chain import format_context_with_citations
        from app.vector_db import vector_store as vs_mod
        from app.vector_db.vector_store import LocalVectorStore

        print(f"\n=== Ziv Think Vector DB & RAG Test Suite (start RAM: {ram_start:.1f} MB) ===\n")

        # 1. Index creation
        store = LocalVectorStore(index_dir=tmp_dir)
        check("1. Vector index creation", store.health()["ok"] is True, f"backend={store.indexer.backend}")

        # 2. Document ingestion
        r1 = store.add(
            title="RAG Guide",
            text="Retrieval Augmented Generation combines semantic vector search with BM25 keyword retrieval in Ziv Think.",
            source_type="upload",
            page_number=1,
            extra_metadata={"topic": "rag"},
        )
        r2 = store.add(
            title="Tamil Notes",
            text="தமிழில் AI உதவியாளர் வேகமாக செயல்படுகிறது மற்றும் ஆவணங்களை தேடுகிறது.",
            source_type="web",
            source_url="https://example.com/ta",
            page_number=2,
        )
        check(
            "2. Document ingestion (EN + TA)",
            r1["status"] == "indexed" and r2["status"] == "indexed" and store.stats()["totalDocuments"] == 2,
            f"docs={store.stats()['totalDocuments']} chunks={store.stats()['totalChunks']}",
        )

        # 3. Chunk embedding shape & L2 normalization
        emb = store.embedder.embed_texts(["test vector embedding"])
        norm = float(np.linalg.norm(emb[0]))
        check(
            "3. Chunk embedding (float32 L2-normalized)",
            emb.dtype == np.float32 and emb.shape[1] == store.embedder.dim and abs(norm - 1.0) < 1e-4,
            f"shape={emb.shape} norm={norm:.4f}",
        )

        # 4. Persistence files written to disk
        check(
            "4. Vector persistence on disk",
            store.persistence.vectors_path.exists() and store.persistence.metadata_path.exists(),
            f"dir={tmp_dir.name}",
        )

        # 5. Index restoration (fresh instance simulating restart)
        reloaded = LocalVectorStore(index_dir=tmp_dir)
        check(
            "5. Index restoration after restart",
            reloaded.stats()["totalChunks"] == store.stats()["totalChunks"]
            and reloaded.stats()["totalDocuments"] == 2,
            f"restored_chunks={reloaded.stats()['totalChunks']}",
        )

        # 6. Cosine similarity search (EN + TA)
        en_hits = reloaded.search("semantic vector BM25 retrieval", top_k=2, metric="cosine")
        ta_hits = reloaded.search("தமிழில் AI ஆவணங்களை", top_k=1, metric="cosine")
        check(
            "6. Cosine similarity search (EN + TA)",
            len(en_hits) >= 1 and en_hits[0]["filename"] == "RAG Guide" and len(ta_hits) >= 1 and ta_hits[0]["filename"] == "Tamil Notes",
            f"en_top={en_hits[0]['filename']} ({en_hits[0]['score']}), ta_top={ta_hits[0]['filename']} ({ta_hits[0]['score']})",
        )

        # 7. Inner product & L2 distance search
        ip_hits = reloaded.search("RAG BM25", top_k=1, metric="ip")
        l2_hits = reloaded.search("RAG BM25", top_k=1, metric="l2")
        check(
            "7. Inner product & L2 distance search",
            len(ip_hits) == 1 and len(l2_hits) == 1 and l2_hits[0]["metric"] == "l2",
            f"ip={ip_hits[0]['score']}, l2_dist={l2_hits[0]['score']}",
        )

        # 8. Metadata filtering & preservation
        web_hits = reloaded.search("தமிழில் AI", top_k=3, source_type="web")
        check(
            "8. Metadata filtering & preservation",
            len(web_hits) == 1 and web_hits[0]["source_url"] == "https://example.com/ta" and web_hits[0]["page_number"] == 2,
            f"filtered={len(web_hits)} page={web_hits[0]['page_number']}",
        )

        # 9. Duplicate detection
        dup = reloaded.add(
            title="RAG Guide Copy",
            text="Retrieval Augmented Generation combines semantic vector search with BM25 keyword retrieval in Ziv Think.",
        )
        check(
            "9. Duplicate document detection",
            dup["status"] == "duplicate" and reloaded.stats()["totalDocuments"] == 2,
            f"status={dup['status']} existing_id={dup['document_id']}",
        )

        # 10. Document update (replaces old chunks, no duplicates)
        upd = reloaded.update(
            document_id=r1["document_id"],
            title="RAG Guide v2",
            text="Updated vector guide using persistent flat float32 index with cosine search.",
        )
        check(
            "10. Document update (no duplicate chunks)",
            upd["updated"] is True and reloaded.stats()["totalDocuments"] == 2 and reloaded.stats()["totalChunks"] == 2,
            f"chunks={reloaded.stats()['totalChunks']} docs={reloaded.stats()['totalDocuments']}",
        )

        # 11. Backup & restore (+ traversal protection)
        bk = reloaded.backup(label="test")
        bad_restore = reloaded.restore("../../etc/passwd")
        reloaded.clear()
        cleared_count = reloaded.stats()["totalChunks"]
        restored_ok = reloaded.restore(bk["backupName"])
        check(
            "11. Backup, restore & path traversal block",
            cleared_count == 0 and restored_ok and not bad_restore and reloaded.stats()["totalChunks"] == 2,
            f"backup={bk['backupName']} restored_chunks={reloaded.stats()['totalChunks']}",
        )

        # 12. Document deletion
        deleted = reloaded.delete(r1["document_id"])
        check(
            "12. Document deletion",
            deleted is True and reloaded.stats()["totalDocuments"] == 1 and reloaded.stats()["totalChunks"] == 1,
            f"remaining_docs={reloaded.stats()['totalDocuments']}",
        )

        # 13. Multi-format document loaders (TXT, CSV, JSON, HTML, DOCX)
        docx_bytes = _make_sample_docx_bytes(
            ["Ziv Think DOCX Loader", "Hybrid retrieval fuses FAISS cosine with BM25."]
        )
        docx_pages = load_document_bytes("guide.docx", docx_bytes)
        csv_pages = load_document_bytes("data.csv", b"name,role\nArjun,Engineer\n")
        html_pages = load_document_bytes("page.html", b"<html><body><h1>Hello RAG</h1><script>x=1</script></body></html>")
        check(
            "13. Multi-format document loaders (DOCX, CSV, HTML)",
            len(docx_pages) == 1
            and "Hybrid retrieval" in docx_pages[0].text
            and len(csv_pages) == 1
            and "Arjun | Engineer" in csv_pages[0].text
            and len(html_pages) == 1
            and "Hello RAG" in html_pages[0].text
            and "x=1" not in html_pages[0].text,
            f"docx_len={len(docx_pages[0].text)}",
        )

        # 14. Page-aware ingestion preserving exact page_number
        mp = store.add_pages(
            title="MultiPage Spec",
            pages=[
                (1, "Introduction to CPU-first local vector databases on Windows 11.", {"format": "pdf"}),
                (4, "Section four covers backup snapshots and restoration verification.", {"format": "pdf"}),
            ],
        )
        mp_hits = store.search("backup snapshots restoration", top_k=2, document_id=mp["document_id"])
        check(
            "14. Page-aware chunk metadata (page_number)",
            mp["page_count"] == 2 and len(mp_hits) >= 1 and mp_hits[0]["page_number"] == 4,
            f"matched_page={mp_hits[0]['page_number'] if mp_hits else None}",
        )

        # 15. Query embedding LRU cache
        store.embedder.clear_cache()
        store.embedder.embed_query("cache test query")
        cache_count = store.embedder.info()["cacheEntries"]
        check("15. Query embedding LRU cache", cache_count == 1, f"cacheEntries={cache_count}")

        # 16. Full Hybrid RAG integration + citations (using temp test doc cleaned up right after)
        test_doc = rag_store.ingest(
            title="Hybrid RAG Test Doc",
            text="Ziv Think fuses persistent local Vector DB cosine similarity with BM25 and TF-IDF using RRF.",
            source_type="upload",
            doc_id="hybrid_test_tmp_doc",
        )
        try:
            hybrid_hits = rag_store.retrieve("persistent Vector DB BM25 RRF", top_k=2)
            ctx, cits = format_context_with_citations(hybrid_hits)
            channels = hybrid_hits[0][0].metadata.get("channels", []) if hybrid_hits else []
            check(
                "16. Hybrid RAG retrieval (Vector+BM25+TF-IDF+Citations)",
                bool(hybrid_hits)
                and "vector" in channels
                and "bm25" in channels
                and "Hybrid RAG Test Doc" in ctx
                and any(c["title"] == "Hybrid RAG Test Doc" for c in cits),
                f"channels={channels} citations={len(cits)}",
            )
        finally:
            rag_store.remove(test_doc["id"])

        # 17. FastAPI /api/vector/* endpoint integration (health, stats, upload, search, delete)
        with TestClient(app) as client:
            h = client.get("/api/vector/health")
            s = client.get("/api/vector/stats")
            up = client.post(
                "/api/vector/upload",
                files={
                    "file": (
                        "api_test.docx",
                        _make_sample_docx_bytes(["FastAPI vector upload smoke test paragraph."]),
                        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                    )
                },
                data={"document_id": "api_smoke_tmp_doc"},
            )
            up_id = up.json().get("document_id") if up.status_code == 200 else None
            try:
                sr = client.post("/api/vector/search", json={"query": "FastAPI vector upload", "topK": 3})
                docs_ep = client.get("/api/vector/documents")
                api_ok = (
                    h.status_code == 200
                    and h.json().get("ok") is True
                    and s.status_code == 200
                    and "memoryMb" in s.json()
                    and up.status_code == 200
                    and sr.status_code == 200
                    and any(hit["document_id"] == up_id for hit in sr.json().get("results", []))
                    and docs_ep.status_code == 200
                )
                check(
                    "17. FastAPI /api/vector/* endpoints (health/stats/upload/search/docs)",
                    api_ok,
                    f"upload={up.status_code} search_hits={sr.json().get('count')}",
                )
            finally:
                if up_id:
                    client.delete(f"/api/vector/delete/{up_id}")
            # Ensure empty live index metadata stays clean after smoke test
            if vs_mod.vector_store.indexer.ntotal == 0 and hasattr(vs_mod.vector_store, "persistence"):
                vs_mod.vector_store.persistence.save(
                    vectors=vs_mod.vector_store.indexer.vectors,
                    metadata=vs_mod.vector_store.meta.to_dict(),
                    faiss_index=vs_mod.vector_store.indexer.faiss_index,
                )

    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)

    ram_end = _rss_mb()
    print(f"\n=== RAM Usage ===")
    print(f"Process RSS: {ram_start:.1f} MB -> {ram_end:.1f} MB (delta: {ram_end - ram_start:+.1f} MB)")
    print(f"\n=== Summary: {passed} passed, {failed} failed ===\n")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
