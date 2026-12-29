"""Unit + integration test suite & RAM monitor for Ziv Think lightweight NLP modules.

Usage:
    backend-python\\.venv\\Scripts\\python.exe backend-python\\test_nlp.py
"""
from __future__ import annotations

import os
import sys

import psutil

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))


def _rss_mb() -> float:
    return psutil.Process(os.getpid()).memory_info().rss / (1024 * 1024)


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

    print(f"\n=== Ziv Think NLP Module Tests (start RAM: {ram_start:.1f} MB) ===\n")

    from app.nlp.intent_detection import detect_intent
    from app.nlp.language_detector import detect_language
    from app.nlp.ner import extract_entities
    from app.nlp.postprocessing import postprocess_response
    from app.nlp.preprocessing import preprocess_text
    from app.nlp.query_rewriter import rewrite_query
    from app.nlp.semantic_analysis import analyze_similarity
    from app.nlp.summarizer import extractive_summarize, summarize_documents
    from app.nlp.tokenizer import estimate_tokens
    from app.rag import RagStore

    # 1. Preprocessing (EN + HTML)
    p = preprocess_text("<b>Running</b>   queries   in   FastAPI!")
    check(
        "1. Preprocessing (clean + lemmatize + stopwords)",
        "run" in p["tokens"] and "fastapi" in p["tokens"] and "<b>" not in p["cleaned"],
        f"tokens={p['tokens']}",
    )

    # 2. Tokenization (EN + TA)
    t = estimate_tokens("FastAPI handles bilingual தமிழ் queries smoothly.")
    check(
        "2. Tokenization (word/subword/approx)",
        t["wordCount"] >= 5 and t["approxLlmTokens"] >= t["wordCount"],
        f"words={t['wordCount']} subwords={t['subwordCount']} approx={t['approxLlmTokens']}",
    )

    # 3. Language Detection (EN, TA, Tanglish)
    l_en = detect_language("How does BM25 retrieval work in Python?")
    l_ta = detect_language("தமிழில் RAG என்றால் என்ன?")
    l_tg = detect_language("backend ku proper setup panniru")
    check(
        "3. Language detection (EN / TA / Tanglish)",
        l_en["language"] == "en" and l_ta["isTamil"] is True and l_tg["isTamil"] is True,
        f"en={l_en['language']}, ta={l_ta['language']}, tanglish={l_tg['language']}",
    )

    # 4. NER
    n = extract_entities(
        "Dr. Arjun Kumar from Google Chennai launched v2.1 on 2025-12-01 with 95% accuracy for ₹500.",
        custom_terms=["Arjun Kumar"],
    )
    labels = set(n["grouped"].keys())
    check(
        "4. NER (PERSON/ORG/LOCATION/DATE/PERCENT/MONEY/VERSION/CUSTOM)",
        {"PERSON", "ORG", "LOCATION", "DATE", "PERCENT", "VERSION", "CUSTOM"}.issubset(labels),
        f"labels={sorted(labels)} count={n['count']}",
    )

    # 5. Intent Detection
    i_sum = detect_intent("Please summarize this PDF document")
    i_cmp = detect_intent("Compare BM25 vs FAISS")
    i_ta = detect_intent("RAG என்றால் என்ன?")
    check(
        "5. Intent detection (summarize / compare / Tamil definition)",
        i_sum["intent"] == "summarization" and i_cmp["intent"] == "comparison" and i_ta["intent"] == "definition",
        f"sum={i_sum['intent']}, cmp={i_cmp['intent']}, ta={i_ta['intent']}",
    )

    # 6. Query Rewriting (follow-up + expansion)
    rw = rewrite_query(
        "Explain it in rag",
        history=[{"role": "user", "content": "Tell me about hybrid BM25 retrieval"}],
    )
    check(
        "6. Query rewriter (follow-up + synonym expansion)",
        rw["isFollowUp"] is True and "retrieval augmented generation" in rw["searchQuery"].lower(),
        f"searchQuery={rw['searchQuery']!r}",
    )

    # 7. Semantic Analysis (TF-IDF cosine)
    sim = analyze_similarity(
        "hybrid search with bm25",
        ["Cooking pasta recipe", "BM25 and TF-IDF enable hybrid keyword and semantic search"],
    )
    check(
        "7. Semantic analysis (TF-IDF cosine ranking)",
        sim[0]["index"] == 1 and sim[0]["score"] > sim[1]["score"],
        f"top_score={sim[0]['score']} vs {sim[1]['score']}",
    )

    # 8. Hybrid RAG Store (Vector + BM25 + TF-IDF + RRF + dedupe + metadata filter)
    store = RagStore()
    d1 = store.ingest(
        title="Doc A",
        text="Hybrid retrieval combines BM25 keyword search with TF-IDF semantic cosine similarity using RRF.",
        source_type="upload",
    )
    d2 = store.ingest(
        title="Doc A Duplicate",
        text="Hybrid retrieval combines BM25 keyword search with TF-IDF semantic cosine similarity using RRF.",
        source_type="upload",
    )
    d3 = store.ingest(
        title="Web B",
        text="Pasta boiling takes ten minutes in salted water.",
        source_type="web",
    )
    try:
        hits = store.retrieve("hybrid BM25 retrieval", top_k=3)
        web_only = store.retrieve("pasta", top_k=3, source_type_filter="web")
        check(
            "8. Hybrid RAG (BM25+TF-IDF RRF + dedupe + metadata filter)",
            len(hits) == 1 and hits[0][0].metadata["title"] == "Doc A" and len(web_only) == 1,
            f"deduped_hits={len(hits)} top_score={hits[0][1]} web_hits={len(web_only)}",
        )
    finally:
        store.remove(d1["id"])
        store.remove(d2["id"])
        store.remove(d3["id"])

    # 9. Summarization (single + multi-doc)
    sample_doc = (
        "FastAPI is a modern Python web framework. "
        "It uses Pydantic for strict data validation. "
        "It supports async request handling and Server-Sent Events streaming. "
        "Combined with LangChain and LangGraph, it powers Ziv Think. "
        "The backend runs smoothly on 8GB RAM laptops."
    )
    summ = extractive_summarize(sample_doc, max_sentences=2)
    md_summ = summarize_documents(
        [{"title": "Doc 1", "text": sample_doc}, {"title": "Doc 2", "text": "BM25 improves keyword recall."}],
        max_sentences=2,
    )
    check(
        "9. Summarization (extractive single + multi-doc)",
        len(summ["selectedSentences"]) == 2 and len(md_summ["sources"]) == 2,
        f"ratio={summ['compressionRatio']} sources={md_summ['sources']}",
    )

    # 10. Post-processing (dedupe + citation preservation)
    pp = postprocess_response(
        "Ziv Think uses hybrid retrieval for better accuracy. Ziv Think uses hybrid retrieval for better accuracy. It runs fast on CPU.",
        sources=[{"title": "Doc A"}, {"title": "Doc A"}],
        dedupe_sentences=True,
    )
    check(
        "10. Post-processing (dedupe + citation preservation)",
        pp.count("hybrid retrieval for better accuracy") == 1 and "Sources: Doc A" in pp,
        f"output={pp!r}",
    )

    ram_end = _rss_mb()
    vm = psutil.virtual_memory()
    print(f"\n=== RAM Usage ===")
    print(f"Process RSS: {ram_start:.1f} MB -> {ram_end:.1f} MB (delta: {ram_end - ram_start:+.1f} MB)")
    print(f"System RAM:  {vm.used / (1024**3):.2f} GB used / {vm.total / (1024**3):.2f} GB total ({vm.available / (1024**3):.2f} GB free)")
    print(f"\n=== Summary: {passed} passed, {failed} failed ===\n")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
