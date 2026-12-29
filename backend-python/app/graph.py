from __future__ import annotations

import time
from typing import Any, TypedDict

from langgraph.graph import END, START, StateGraph

from app.nlp.language_detector import detect_language
from app.nlp.query_rewriter import rewrite_query
from app.rag import rag_store, scrape_and_index_url
from app.rag.rag_chain import format_context_with_citations
from app.scraper import extract_urls, search_wikipedia


class RagGraphState(TypedDict, total=False):
    query: str
    search_query: str
    tool: str | None
    language: str | None
    enable_docs: bool
    enable_wikipedia: bool
    urls: list[str]
    need_wiki: bool
    need_docs: bool
    nlp_analysis: dict[str, Any]
    snippets: list[str]
    steps: list[dict[str, Any]]
    sources: list[dict[str, Any]]
    context_block: str


def _detect_wiki_lang(query: str, language: str | None) -> str:
    detected = detect_language(query)
    if detected.get("isTamil") or language == "தமிழ் (Tamil)":
        return "ta"
    return "en"


async def _route_node(state: RagGraphState) -> dict[str, Any]:
    query = (state.get("query") or "").strip()
    tool = state.get("tool") or ""
    urls = extract_urls(query, limit=2)

    # NLP Query Understanding + Rewriting (CPU-only, <1ms)
    rewrite_info = rewrite_query(query)
    search_query = rewrite_info["searchQuery"] or query
    intent = rewrite_info["intent"]

    need_wiki = bool(
        state.get("enable_wikipedia", True)
        and len(query) >= 4
        and intent not in {"conversational", "document_search"}
        and (
            tool in {"Search", "Deep Search"}
            or intent in {"definition", "explanation", "comparison", "question_answering"}
            or (not urls and len(query.split()) >= 3)
        )
    )

    return {
        "search_query": search_query,
        "urls": urls,
        "need_docs": bool(state.get("enable_docs", True)),
        "need_wiki": need_wiki,
        "nlp_analysis": {
            "intent": intent,
            "language": rewrite_info["language"],
            "rewrittenQuery": rewrite_info["rewritten"],
            "searchQuery": search_query,
            "expansions": rewrite_info["expansionsAdded"],
        },
        "snippets": [],
        "steps": [],
        "sources": [],
    }


async def _scrape_node(state: RagGraphState) -> dict[str, Any]:
    urls = state.get("urls") or []
    if not urls:
        return {}

    snippets = list(state.get("snippets") or [])
    steps = list(state.get("steps") or [])
    sources = list(state.get("sources") or [])

    for url in urls:
        t0 = time.monotonic()
        try:
            scraped = await scrape_and_index_url(url)
            elapsed = f"{time.monotonic() - t0:.1f}s"
            snippets.append(
                f"[Web Source: {scraped['title']} ({scraped['url']})]\n{scraped['text'][:3500]}"
            )
            sources.append(
                {
                    "title": scraped["title"],
                    "sourceType": "web",
                    "url": scraped["url"],
                }
            )
            steps.append(
                {
                    "kind": "search",
                    "label": f"Scraped {scraped['title']}",
                    "detail": scraped["url"],
                    "duration": elapsed,
                }
            )
        except Exception as exc:
            steps.append(
                {
                    "kind": "search",
                    "label": f"Skipped URL ({url})",
                    "detail": str(exc)[:120],
                }
            )

    return {"snippets": snippets, "steps": steps, "sources": sources}


async def _docs_node(state: RagGraphState) -> dict[str, Any]:
    if not state.get("need_docs"):
        return {}

    t0 = time.monotonic()
    search_query = state.get("search_query") or state.get("query") or ""
    hits = rag_store.retrieve(search_query, top_k=4)
    if not hits:
        return {}

    snippets = list(state.get("snippets") or [])
    steps = list(state.get("steps") or [])
    sources = list(state.get("sources") or [])
    seen_titles: set[str] = {s["title"] for s in sources}

    context_snippets, doc_citations = format_context_with_citations(hits, max_items=4)
    if context_snippets:
        snippets.append(context_snippets.split("\n\n", 1)[-1])
    for doc, score in hits:
        title = str(doc.metadata.get("title") or "Document")
        page = int(doc.metadata.get("page_number") or 1)
        channels = list(doc.metadata.get("channels") or ["vector"])
        channel_label = "+".join(c.upper() if c != "vector" else "Vector" for c in channels)
        if title not in seen_titles:
            seen_titles.add(title)
            match_cit = next((c for c in doc_citations if c.get("title") == title), {})
            sources.append(
                {
                    "title": title,
                    "sourceType": match_cit.get("sourceType", "upload"),
                    "pageNumber": page,
                    **({"url": match_cit["url"]} if match_cit.get("url") else {}),
                }
            )
            steps.append(
                {
                    "kind": "file",
                    "label": f"Read {title}",
                    "detail": f"Hybrid {channel_label} match (p.{page}, score {score:.2f})",
                    "duration": f"{time.monotonic() - t0:.1f}s",
                    "targetFileName": title,
                }
            )

    return {"snippets": snippets, "steps": steps, "sources": sources}


async def _wikipedia_node(state: RagGraphState) -> dict[str, Any]:
    if not state.get("need_wiki"):
        return {}

    query = (state.get("query") or "").strip()
    lang = _detect_wiki_lang(query, state.get("language"))
    t0 = time.monotonic()
    articles = await search_wikipedia(query, lang=lang, limit=2)
    if not articles:
        return {}

    snippets = list(state.get("snippets") or [])
    steps = list(state.get("steps") or [])
    sources = list(state.get("sources") or [])
    seen_titles: set[str] = {s["title"] for s in sources}

    for article in articles:
        title = article["title"]
        snippets.append(
            f"[Wikipedia ({article['lang'].upper()}): {title} ({article['url']})]\n{article['summary']}"
        )
        if title not in seen_titles:
            seen_titles.add(title)
            sources.append(
                {
                    "title": title,
                    "sourceType": "wikipedia",
                    "url": article["url"],
                }
            )
        steps.append(
            {
                "kind": "search",
                "label": f"Wikipedia: {title}",
                "detail": article["url"],
                "duration": f"{time.monotonic() - t0:.1f}s",
            }
        )

    return {"snippets": snippets, "steps": steps, "sources": sources}


async def _synthesize_node(state: RagGraphState) -> dict[str, Any]:
    snippets = state.get("snippets") or []
    if not snippets:
        return {"context_block": ""}

    joined = "\n\n".join(snippets[:6])
    context_block = (
        "Use the following retrieved context to ground your answer accurately. "
        "Cite source titles naturally when relevant, and do not invent facts outside the context.\n\n"
        f"{joined}"
    )
    return {"context_block": context_block}


def _build_rag_graph():
    builder = StateGraph(RagGraphState)
    builder.add_node("route", _route_node)
    builder.add_node("scrape", _scrape_node)
    builder.add_node("docs", _docs_node)
    builder.add_node("wikipedia", _wikipedia_node)
    builder.add_node("synthesize", _synthesize_node)

    builder.add_edge(START, "route")
    builder.add_edge("route", "scrape")
    builder.add_edge("scrape", "docs")
    builder.add_edge("docs", "wikipedia")
    builder.add_edge("wikipedia", "synthesize")
    builder.add_edge("synthesize", END)
    return builder.compile()


rag_graph = _build_rag_graph()


async def run_agentic_rag(
    query: str,
    tool: str | None = None,
    language: str | None = None,
    enable_docs: bool = True,
    enable_wikipedia: bool = True,
) -> dict[str, Any]:
    final_state = await rag_graph.ainvoke(
        {
            "query": query,
            "tool": tool,
            "language": language,
            "enable_docs": enable_docs,
            "enable_wikipedia": enable_wikipedia,
        }
    )
    return {
        "contextBlock": final_state.get("context_block", ""),
        "steps": final_state.get("steps", []),
        "sources": final_state.get("sources", []),
        "nlpAnalysis": final_state.get("nlp_analysis", {}),
    }
