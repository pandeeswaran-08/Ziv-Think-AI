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

_SENT_SPLIT_RE = re.compile(r"(?<=[.!?।])\s+(?=[\w\u0B80-\u0BFF\"'(])")
_WHITESPACE_RE = re.compile(r"[ \t\r\f\v]+")
_MULTI_NEWLINE_RE = re.compile(r"\n{3,}")
_HTML_TAG_RE = re.compile(r"<[^>]+>")
_TOKEN_RE = re.compile(r"[\w\u0B80-\u0BFF']+", re.UNICODE)

# Lightweight English suffix rules (avoid heavy NLTK/spaCy RAM overhead)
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


def normalize_unicode(text: str) -> str:
    """Normalize Unicode using NFC (preserves Tamil combining marks cleanly)."""
    return unicodedata.normalize("NFC", text or "")


def clean_text(text: str, lowercase: bool = False, strip_html: bool = True) -> str:
    """Clean control characters, optional HTML tags, and collapse whitespace."""
    value = normalize_unicode(text)
    if strip_html:
        value = _HTML_TAG_RE.sub(" ", value)
    # Remove non-printable control chars except newline/tab
    value = "".join(ch for ch in value if ch == "\n" or ch == "\t" or ord(ch) >= 32)
    value = value.replace("\r\n", "\n").replace("\r", "\n")
    lines = [_WHITESPACE_RE.sub(" ", line).strip() for line in value.split("\n")]
    value = "\n".join(lines)
    value = _MULTI_NEWLINE_RE.sub("\n\n", value).strip()
    if lowercase:
        value = value.lower()
    return value


def segment_sentences(text: str) -> list[str]:
    """Split English and Tamil text into sentences without external models."""
    cleaned = clean_text(text, lowercase=False)
    if not cleaned:
        return []
    sentences: list[str] = []
    for paragraph in cleaned.split("\n"):
        para = paragraph.strip()
        if not para:
            continue
        parts = _SENT_SPLIT_RE.split(para)
        for part in parts:
            s = part.strip()
            if s:
                sentences.append(s)
    return sentences


def simple_lemmatize(word: str) -> str:
    """Lightweight English lemmatizer; leaves Tamil tokens untouched."""
    w = word.lower().strip("'")
    if len(w) <= 3 or any("\u0B80" <= ch <= "\u0BFF" for ch in w):
        return w
    if w in _LEMMA_MAP:
        return _LEMMA_MAP[w]
    if w.endswith("ies") and len(w) > 4:
        return w[:-3] + "y"
    if w.endswith("ing") and len(w) > 5:
        base = w[:-3]
        if len(base) >= 3 and base[-1] == base[-2]:
            return base[:-1]
        return base
    if w.endswith("ed") and len(w) > 4:
        base = w[:-2]
        if len(base) >= 3 and base[-1] == base[-2]:
            return base[:-1]
        return base
    if w.endswith("es") and len(w) > 4 and w[-3] in "sxz":
        return w[:-2]
    if w.endswith("s") and not w.endswith("ss") and len(w) > 3:
        return w[:-1]
    return w


def simple_stem(word: str) -> str:
    """Lightweight Porter-style suffix stripper for English; preserves Tamil."""
    w = simple_lemmatize(word)
    if len(w) <= 4 or any("\u0B80" <= ch <= "\u0BFF" for ch in w):
        return w
    for suffix in ("ation", "tion", "ment", "ness", "able", "ible", "ally", "ity", "ize", "ise", "ous", "ive", "ful", "less", "ly"):
        if w.endswith(suffix) and len(w) - len(suffix) >= 3:
            return w[: -len(suffix)]
    return w


def preprocess_text(
    text: str,
    remove_stopwords: bool = True,
    lemmatize: bool = True,
    stem: bool = False,
    lowercase: bool = True,
) -> dict[str, Any]:
    """Full CPU-light preprocessing pipeline for English & Tamil text."""
    normalized = normalize_unicode(text)
    cleaned = clean_text(normalized, lowercase=lowercase)
    sentences = segment_sentences(normalized)
    raw_tokens = _TOKEN_RE.findall(cleaned)

    processed_tokens: list[str] = []
    removed_count = 0
    for tok in raw_tokens:
        low = tok.lower()
        if remove_stopwords and low in ALL_STOPWORDS:
            removed_count += 1
            continue
        if len(low) < 2 and not low.isdigit():
            continue
        out = low
        if stem:
            out = simple_stem(out)
        elif lemmatize:
            out = simple_lemmatize(out)
        processed_tokens.append(out)

    return {
        "original": text,
        "cleaned": cleaned,
        "sentences": sentences,
        "sentenceCount": len(sentences),
        "rawTokenCount": len(raw_tokens),
        "stopwordsRemoved": removed_count,
        "tokens": processed_tokens,
        "processedText": " ".join(processed_tokens),
    }
