from __future__ import annotations

import re
from typing import Any

_TAMIL_CHAR_RE = re.compile(r"[\u0B80-\u0BFF]")
_LATIN_CHAR_RE = re.compile(r"[A-Za-z]")
_TANGLISH_HINTS = frozenset(
    {
        "enna", "epdi", "eppadi", "yen", "yaar", "enga", "eppo", "sollu",
        "pannu", "panniru", "venum", "iruku", "irukku", "illa", "illai",
        "kudu", "pathu", "panni", "mattum", "vanakkam", "nandri", "machan",
        "da", "di", "bro", "ku", "la", "nu",
    }
)


def detect_language(text: str) -> dict[str, Any]:
    """Detect English, Tamil, Tanglish (romanized Tamil), or mixed EN+TA."""
    sample = (text or "").strip()
    if not sample:
        return {"language": "unknown", "label": "Unknown", "confidence": 0.0, "isTamil": False, "isMixed": False, "method": "empty"}

    tamil_chars = len(_TAMIL_CHAR_RE.findall(sample))
    latin_chars = len(_LATIN_CHAR_RE.findall(sample))
    total_alpha = max(1, tamil_chars + latin_chars)
    tamil_ratio = tamil_chars / total_alpha

    # Check romanized Tamil (Tanglish) hints
    words = re.findall(r"[a-z]+", sample.lower())
    tanglish_hits = sum(1 for w in words if w in _TANGLISH_HINTS)

    if tamil_chars > 0 and latin_chars > 0:
        if tamil_ratio >= 0.25:
            return {
                "language": "ta-en",
                "label": "Tamil + English",
                "confidence": round(min(0.98, 0.75 + tamil_ratio * 0.2), 2),
                "isTamil": True,
                "isMixed": True,
                "tamilRatio": round(tamil_ratio, 2),
                "method": "script-ratio",
            }
    if tamil_ratio >= 0.5:
        return {
            "language": "ta",
            "label": "Tamil (தமிழ்)",
            "confidence": round(min(0.99, 0.8 + tamil_ratio * 0.19), 2),
            "isTamil": True,
            "isMixed": False,
            "tamilRatio": round(tamil_ratio, 2),
            "method": "script-ratio",
        }

    if tanglish_hits >= 2 or (tanglish_hits >= 1 and len(words) <= 6):
        return {
            "language": "ta-en",
            "label": "Tanglish (Tamil + English)",
            "confidence": round(min(0.9, 0.6 + tanglish_hits * 0.08), 2),
            "isTamil": True,
            "isMixed": True,
            "tamilRatio": round(tamil_ratio, 2),
            "method": "tanglish-heuristic",
        }

    # Try lightweight langdetect when installed
    try:
        from langdetect import DetectorFactory, detect_langs

        DetectorFactory.seed = 0
        langs = detect_langs(sample)
        if langs:
            top = langs[0]
            code = str(top.lang)
            conf = round(float(top.prob), 2)
            label_map = {"en": "English", "ta": "Tamil (தமிழ்)", "hi": "Hindi", "fr": "French", "es": "Spanish"}
            return {
                "language": code,
                "label": label_map.get(code, code.upper()),
                "confidence": conf,
                "isTamil": code == "ta",
                "isMixed": False,
                "tamilRatio": round(tamil_ratio, 2),
                "method": "langdetect",
            }
    except Exception:
        pass

    return {
        "language": "en",
        "label": "English",
        "confidence": 0.7 if latin_chars > 0 else 0.5,
        "isTamil": False,
        "isMixed": False,
        "tamilRatio": round(tamil_ratio, 2),
        "method": "script-fallback",
    }
