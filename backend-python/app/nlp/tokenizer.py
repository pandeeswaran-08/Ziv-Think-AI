from __future__ import annotations

import re
from typing import Any

from app.nlp.preprocessing import clean_text, segment_sentences

_WORD_RE = re.compile(r"[\w\u0B80-\u0BFF']+|[^\w\s\u0B80-\u0BFF]", re.UNICODE)
_ALPHA_WORD_RE = re.compile(r"[\w\u0B80-\u0BFF']+", re.UNICODE)
_SUBWORD_RE = re.compile(
    r"(un|re|in|dis|pre|non|sub|auto|multi|trans|inter)?"
    r"([\w\u0B80-\u0BFF]+?)"
    r"(ing|tion|ation|ment|ness|able|ible|ized|ise|ize|ers|est|ies|ed|ly|es|s)?$",
    re.IGNORECASE | re.UNICODE,
)


def tokenize_words(text: str, include_punctuation: bool = False) -> list[str]:
    """Word tokenization supporting English and Tamil Unicode scripts."""
    cleaned = clean_text(text)
    if not cleaned:
        return []
    pattern = _WORD_RE if include_punctuation else _ALPHA_WORD_RE
    return pattern.findall(cleaned)


def tokenize_sentences(text: str) -> list[str]:
    """Sentence tokenization wrapper."""
    return segment_sentences(text)


def tokenize_subwords(word: str) -> list[str]:
    """Lightweight deterministic subword splitter (zero-RAM alternative to loading HF tokenizers)."""
    if not word:
        return []
    if any("\u0B80" <= ch <= "\u0BFF" for ch in word) or len(word) <= 5:
        return [word]
    match = _SUBWORD_RE.match(word)
    if not match:
        return [word]
    prefix, stem, suffix = match.groups()
    pieces: list[str] = []
    if prefix and len(stem) >= 3:
        pieces.append(prefix)
    pieces.append(stem)
    if suffix and len(stem) >= 3:
        pieces.append(f"##{suffix}")
    return pieces if len(pieces) > 1 else [word]


def estimate_tokens(text: str) -> dict[str, Any]:
    """Compute word, sentence, subword, and approximate LLM token counts."""
    words = tokenize_words(text)
    sentences = tokenize_sentences(text)
    subwords: list[str] = []
    for w in words:
        subwords.extend(tokenize_subwords(w))

    # Practical LLM approximation: ~1.3 tokens per English word, slightly higher for Tamil chars
    tamil_chars = sum(1 for ch in (text or "") if "\u0B80" <= ch <= "\u0BFF")
    approx_llm_tokens = max(
        len(subwords),
        int(round(len(words) * 1.25 + tamil_chars * 0.2)),
    ) if text and text.strip() else 0

    return {
        "wordCount": len(words),
        "sentenceCount": len(sentences),
        "subwordCount": len(subwords),
        "approxLlmTokens": approx_llm_tokens,
        "words": words[:200],
        "subwords": subwords[:200],
        "tokenizer": "lightweight-en-ta",
    }
