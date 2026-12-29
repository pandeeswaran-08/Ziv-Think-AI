from __future__ import annotations

import re
import unicodedata
from typing import Any

EN_STOPWORDS: frozenset[str] = frozenset(
    {
        "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "has",
        "have", "had", "he", "her", "his", "how", "i", "in", "is", "it", "its",
        "me", "my", "no", "not", "of", "on", "or", "our", "she", "so", "that",
        "the", "their", "them", "they", "this", "to", "us", "was", "we", "were",
        "what", "when", "where", "which", "who", "why", "will", "with", "you",
        "your", "can", "could", "would", "should", "do", "does", "did", "about",
        "please", "tell", "give", "explain", "summary", "summarize", "into",
        "than", "then", "there", "these", "those", "very", "just", "also",
    }
)

TA_STOPWORDS: frozenset[str] = frozenset(
    {
        "மற்றும்", "அல்லது", "ஆனால்", "இது", "அது", "இந்த", "அந்த", "ஒரு",
        "என்", "உன்", "நாம்", "நான்", "நீ", "அவர்", "அவர்கள்", "இல்", "ஆக",
        "உள்ளது", "இல்லை", "என்ன", "எப்படி", "ஏன்", "எங்கே", "எப்போது",
        "யார்", "பற்றி", "கூறு", "சொல்", "விளக்கு",
    }
)

ALL_STOPWORDS: frozenset[str] = EN_STOPWORDS | TA_STOPWORDS

_WHITESPACE_RE = re.compile(r"[ \t\r\f\v]+")
_MULTI_NEWLINE_RE = re.compile(r"\n{3,}")
_HTML_TAG_RE = re.compile(r"<[^>]+>")
_TOKEN_RE = re.compile(r"[\w\u0B80-\u0BFF']+", re.UNICODE)

_LEMMA_MAP: dict[str, str] = {
    "running": "run", "runs": "run", "ran": "run",
    "searching": "search", "searches": "search", "searched": "search",
    "retrieving": "retrieve", "retrieves": "retrieve", "retrieved": "retrieve",
    "embeddings": "embedding", "models": "model", "queries": "query",
    "documents": "document", "summaries": "summary", "summarizing": "summarize",
    "entities": "entity", "tokens": "token", "languages": "language",
    "comparing": "compare", "comparison": "compare", "explaining": "explain",
    "analyses": "analysis", "analyzing": "analyze", "building": "build",
    "using": "use", "used": "use", "uses": "use", "better": "good",
    "best": "good", "went": "go", "going": "go", "making": "make",
}


def clean_text(text: str, lowercase: bool = False, strip_html: bool = True) -> str:
    """Clean control chars, optional HTML tags, and collapse whitespace (NFC Unicode)."""
    value = unicodedata.normalize("NFC", text or "")
    if strip_html:
        value = _HTML_TAG_RE.sub(" ", value)
    value = "".join(ch for ch in value if ch == "\n" or ch == "\t" or ord(ch) >= 32)
    value = value.replace("\r\n", "\n").replace("\r", "\n")
    lines = [_WHITESPACE_RE.sub(" ", line).strip() for line in value.split("\n")]
    value = "\n".join(lines)
    value = _MULTI_NEWLINE_RE.sub("\n\n", value).strip()
    return value.lower() if lowercase else value


def simple_lemmatize(word: str) -> str:
    w = word.lower().strip("'")
    if len(w) <= 3 or any("\u0B80" <= ch <= "\u0BFF" for ch in w):
        return w
    if w in _LEMMA_MAP:
        return _LEMMA_MAP[w]
    if w.endswith("ies") and len(w) > 4:
        return w[:-3] + "y"
    if w.endswith("ing") and len(w) > 5:
        base = w[:-3]
        return base[:-1] if len(base) >= 3 and base[-1] == base[-2] else base
    if w.endswith("ed") and len(w) > 4:
        base = w[:-2]
        return base[:-1] if len(base) >= 3 and base[-1] == base[-2] else base
    if w.endswith("es") and len(w) > 4 and w[-3] in "sxz":
        return w[:-2]
    if w.endswith("s") and not w.endswith("ss") and len(w) > 3:
        return w[:-1]
    return w


def preprocess_text(
    text: str,
    remove_stopwords: bool = True,
    lemmatize: bool = True,
    lowercase: bool = True,
) -> dict[str, Any]:
    cleaned = clean_text(text, lowercase=lowercase)
    raw_tokens = _TOKEN_RE.findall(cleaned)
    tokens: list[str] = []
    for tok in raw_tokens:
        low = tok.lower()
        if remove_stopwords and low in ALL_STOPWORDS:
            continue
        if len(low) < 2 and not low.isdigit():
            continue
        tokens.append(simple_lemmatize(low) if lemmatize else low)
    return {"cleaned": cleaned, "tokens": tokens}
