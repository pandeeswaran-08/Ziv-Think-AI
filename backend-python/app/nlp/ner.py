from __future__ import annotations

import re
from typing import Any

# Lightweight rule/regex NER (zero heavy spaCy RAM overhead; works on EN + TA)
_URL_RE = re.compile(r"https?://[^\s<>\"')\]}]+", re.IGNORECASE)
_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_DATE_RE = re.compile(
    r"\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|"
    r"(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|"
    r"Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:,\s*\d{4})?|"
    r"(?:19|20)\d{2})\b",
    re.IGNORECASE,
)
_PERCENT_RE = re.compile(r"\b\d+(?:\.\d+)?%")
_CURRENCY_RE = re.compile(r"(?:₹|\$|€|£|Rs\.?\s*|INR\s*|USD\s*)\d[\d,]*(?:\.\d+)?", re.IGNORECASE)
_NUMBER_RE = re.compile(r"\b\d+(?:[.,]\d+)?\s*(?:GB|MB|KB|TB|GHz|MHz|ms|sec|min|hr|hrs|km|kg|cm|mm|tokens|pages|items)?\b", re.IGNORECASE)
_VERSION_RE = re.compile(r"\bv?\d+\.\d+(?:\.\d+)?\b", re.IGNORECASE)
_PERSON_TITLE_RE = re.compile(r"\b(?:Dr|Mr|Mrs|Ms|Prof|Shri|Er)\.\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?")
_ORG_SUFFIX_RE = re.compile(
    r"\b[A-Z][A-Za-z0-9&]+(?:\s+[A-Z][A-Za-z0-9&]+){0,3}\s+"
    r"(?:Inc|Corp|Ltd|LLC|Technologies|Labs|AI|University|College|Institute|Systems|Solutions|Group|Bank)\b\.?"
)
_KNOWN_ORGS = (
    "Google", "OpenAI", "Meta", "Microsoft", "Amazon", "Apple", "NVIDIA", "Intel",
    "Groq", "Dell", "FastAPI", "LangChain", "LangGraph", "Wikipedia", "Hugging Face", "GitHub",
)
_KNOWN_LOCATIONS = (
    "India", "Chennai", "Tamil Nadu", "Bengaluru", "Bangalore", "Mumbai", "Delhi",
    "Hyderabad", "Coimbatore", "Madurai", "Trichy", "USA", "United States", "UK",
    "London", "Singapore", "Europe", "Asia",
)


def _add_entity(
    results: list[dict[str, Any]],
    seen: set[tuple[str, str]],
    text: str,
    label: str,
    start: int,
    end: int,
) -> None:
    cleaned = text.strip().rstrip(".,;:!?")
    if not cleaned:
        return
    key = (cleaned.lower(), label)
    if key in seen:
        return
    seen.add(key)
    results.append({"text": cleaned, "label": label, "start": start, "end": end})


def extract_entities(text: str, custom_terms: list[str] | None = None) -> dict[str, Any]:
    """Extract entities using lightweight regex & dictionary rules (CPU-only, <1 MB RAM)."""
    source = text or ""
    entities: list[dict[str, Any]] = []
    seen: set[tuple[str, str]] = set()

    for label, pattern in (
        ("URL", _URL_RE),
        ("EMAIL", _EMAIL_RE),
        ("DATE", _DATE_RE),
        ("PERCENT", _PERCENT_RE),
        ("MONEY", _CURRENCY_RE),
        ("VERSION", _VERSION_RE),
        ("PERSON", _PERSON_TITLE_RE),
        ("ORG", _ORG_SUFFIX_RE),
        ("NUMBER", _NUMBER_RE),
    ):
        for m in pattern.finditer(source):
            _add_entity(entities, seen, m.group(0), label, m.start(), m.end())

    for org in _KNOWN_ORGS:
        for m in re.finditer(rf"\b{re.escape(org)}\b", source, re.IGNORECASE):
            _add_entity(entities, seen, m.group(0), "ORG", m.start(), m.end())

    for loc in _KNOWN_LOCATIONS:
        for m in re.finditer(rf"\b{re.escape(loc)}\b", source, re.IGNORECASE):
            _add_entity(entities, seen, m.group(0), "LOCATION", m.start(), m.end())

    if custom_terms:
        for term in custom_terms:
            t = term.strip()
            if not t:
                continue
            for m in re.finditer(re.escape(t), source, re.IGNORECASE):
                _add_entity(entities, seen, m.group(0), "CUSTOM", m.start(), m.end())

    entities.sort(key=lambda e: (e["start"], -len(e["text"])))

    grouped: dict[str, list[str]] = {}
    for ent in entities:
        grouped.setdefault(ent["label"], []).append(ent["text"])

    return {
        "entities": entities,
        "grouped": grouped,
        "count": len(entities),
        "method": "lightweight-rule-ner",
    }
