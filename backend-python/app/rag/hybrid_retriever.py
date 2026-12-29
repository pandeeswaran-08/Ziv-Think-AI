from __future__ import annotations

import re
from typing import Any

from langchain_core.documents import Document
from rank_bm25 import BM25Okapi

from app.nlp.preprocessing import preprocess_text
from app.nlp.semantic_analysis import tfidf_cosine_scores
from app.rag.reranker import rerank_documents
from app.rag.retriever import retrieve_from_vector_db
from app.vector_db.vector_store import LocalVectorStore, vector_store


def _tokenize(text: str) -> list[str]:
    return preprocess_text(text, remove_stopwords=True, lemmatize=True)["tokens"]


def _content_key(doc: Document) -> str:
    doc_id = doc.metadata.get("doc_id") or ""
    page = doc.metadata.get("page_number") or 1
    fp = re.sub(r"\s+", " ", doc.page_content.lower()).strip()[:160]
    return f"{doc_id}|{page}|{fp}"


def hybrid_retrieve(
    query: str,
    docs: list[Document],
    token_lists: list[list[str]],
    top_k: int = 4,
    source_type_filter: str | None = None,
    store: LocalVectorStore | None = None,
) -> list[tuple[Document, float]]:
    """Fuse Vector DB Cosine + BM25 + TF-IDF Cosine via RRF, then rerank."""
    query_tokens = _tokenize(query)
    if not query or not query.strip():
        return []

    active_store = store or vector_store
    k_rrf = 60.0
    fetch_k = max(top_k * 3, 12)

    fused: dict[str, tuple[Document, float, list[str]]] = {}

    def _add_rank(doc: Document, rank: int, channel: str, bonus: float = 0.0) -> None:
        key = _content_key(doc)
        contrib = (1.0 / (k_rrf + rank)) * 30.0 + bonus
        if key in fused:
            existing_doc, existing_score, channels = fused[key]
            if channel not in channels:
                channels.append(channel)
            existing_doc.metadata["channels"] = list(channels)
            fused[key] = (existing_doc, existing_score + contrib, channels)
        else:
            doc_copy = Document(
                page_content=doc.page_content,
                metadata={**doc.metadata, "channels": [channel]},
            )
            fused[key] = (doc_copy, contrib, [channel])

    # 1. Persistent local Vector DB semantic search (always queried!)
    if active_store.indexer.ntotal > 0:
        vec_hits = retrieve_from_vector_db(
            query=query,
            top_k=fetch_k,
            metric="cosine",
            min_score=0.08,
            source_type=source_type_filter,
            store=active_store,
        )
        for rank, (doc, score) in enumerate(vec_hits, start=1):
            _add_rank(doc, rank, "vector", bonus=float(score) * 0.45)

    # 2. BM25 + TF-IDF over active in-memory corpus (when populated)
    if docs and query_tokens:
        if len(docs) == 1:
            # BM25Okapi IDF is negative for N=1; use direct token overlap check
            q_set = set(query_tokens)
            d_set = set(token_lists[0])
            bm25_scores = [float(len(q_set & d_set))]
        else:
            bm25 = BM25Okapi([tl or ["_empty_"] for tl in token_lists])
            bm25_scores = [float(s) for s in bm25.get_scores(query_tokens)]
        texts_for_tfidf = [f"{d.metadata.get('title', '')} {d.page_content}" for d in docs]
        tfidf_scores = tfidf_cosine_scores(query, texts_for_tfidf)

        bm25_order = sorted(range(len(docs)), key=lambda i: bm25_scores[i], reverse=True)
        tfidf_order = sorted(range(len(docs)), key=lambda i: tfidf_scores[i], reverse=True)

        for rank, idx in enumerate(bm25_order[:fetch_k], start=1):
            if bm25_scores[idx] > 0.0:
                _add_rank(docs[idx], rank, "bm25")

        for rank, idx in enumerate(tfidf_order[:fetch_k], start=1):
            if tfidf_scores[idx] > 0.0:
                _add_rank(docs[idx], rank, "tfidf", bonus=float(tfidf_scores[idx]) * 0.35)

    if not fused:
        return []

    candidates = [(doc, score) for doc, score, _ in fused.values()]
    return rerank_documents(query=query, candidates=candidates, top_k=top_k, dedupe=True)
