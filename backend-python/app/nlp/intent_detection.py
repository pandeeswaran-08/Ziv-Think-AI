from __future__ import annotations

import re
from typing import Any

_INTENT_RULES: list[tuple[str, float, tuple[str, ...]]] = [
    (
        "summarization",
        0.92,
        ("summarize", "summary", "tldr", "tl;dr", "brief", "short note", "key points", "distill", "சுருக்கம்", "சுருக்கு"),
    ),
    (
        "comparison",
        0.9,
        ("compare", "vs", "versus", "difference between", "better than", "pros and cons", "ஒப்பிடு", "வேறுபாடு"),
    ),
    (
        "definition",
        0.88,
        ("what is ", "what are ", "define ", "meaning of", "stands for", "என்றால் என்ன", "பொருள் என்ன"),
    ),
    (
        "document_search",
        0.87,
        ("in the document", "in my doc", "in the file", "from the pdf", "search my", "find in", "uploaded", "ஆவணத்தில்", "கோப்பில்"),
    ),
    (
        "explanation",
        0.84,
        ("explain", "how does", "how to", "why does", "why is", "walk me through", "teach me", "விளக்கு", "எப்படி"),
    ),
    (
        "conversational",
        0.85,
        ("hi", "hello", "hey", "good morning", "good evening", "thanks", "thank you", "bye", "vanakkam", "வணக்கம்", "நன்றி"),
    ),
    (
        "question_answering",
        0.75,
        ("who ", "when ", "where ", "which ", "how many", "how much", "can you", "is it", "does it", "யார்", "எங்கே", "எப்போது"),
    ),
]


def detect_intent(text: str) -> dict[str, Any]:
    """Rule-based zero-RAM intent classifier for English, Tamil, and Tanglish queries."""
    raw = (text or "").strip()
    low = raw.lower()
    if not low:
        return {"intent": "unknown", "confidence": 0.0, "matchedPatterns": [], "allScores": {}}

    scores: dict[str, float] = {}
    matched: dict[str, list[str]] = {}

    for intent, base_conf, patterns in _INTENT_RULES:
        hits = [p for p in patterns if (p in low if len(p) > 3 else re.search(rf"\b{re.escape(p)}\b", low))]
        if hits:
            # Conversational only wins on short greetings
            if intent == "conversational" and len(low.split()) > 6:
                continue
            scores[intent] = round(min(0.98, base_conf + (len(hits) - 1) * 0.03), 2)
            matched[intent] = hits

    if not scores:
        if raw.endswith("?"):
            return {
                "intent": "question_answering",
                "confidence": 0.65,
                "matchedPatterns": ["?"],
                "allScores": {"question_answering": 0.65},
            }
        return {
            "intent": "general_query",
            "confidence": 0.55,
            "matchedPatterns": [],
            "allScores": {"general_query": 0.55},
        }

    top_intent = max(scores, key=lambda k: scores[k])
    return {
        "intent": top_intent,
        "confidence": scores[top_intent],
        "matchedPatterns": matched.get(top_intent, []),
        "allScores": scores,
    }
