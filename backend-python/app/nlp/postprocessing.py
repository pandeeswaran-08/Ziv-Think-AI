from __future__ import annotations

import re
from typing import Any

from app.nlp.preprocessing import clean_text, segment_sentences

_CITATION_RE = re.compile(r"\[(?:Document|Web Source|Wikipedia)[^\]]*\]|\[\d+\]")


def postprocess_response(
    text: str,
    sources: list[dict[str, Any]] | None = None,
    dedupe_sentences: bool = True,
) -> str:
    """Clean LLM output, remove exact duplicate sentences, and preserve citations."""
    cleaned = clean_text(text, lowercase=False, strip_html=False)
    if not cleaned:
        return ""

    if dedupe_sentences:
        lines_out: list[str] = []
        seen_norm: set[str] = set()
        for line in cleaned.split("\n"):
            stripped = line.strip()
            if not stripped:
                lines_out.append("")
                continue
            # Keep markdown headings, bullets, and code fences untouched
            if stripped.startswith(("#", "-", "*", "`", "|", ">")) or re.match(r"^\d+\.", stripped):
                lines_out.append(line)
                continue
            sents = segment_sentences(stripped)
            kept: list[str] = []
            for s in sents:
                norm = re.sub(r"\s+", " ", s.lower()).strip()
                if norm in seen_norm and len(norm) > 20:
                    continue
                seen_norm.add(norm)
                kept.append(s)
            if kept:
                lines_out.append(" ".join(kept))
        cleaned = "\n".join(lines_out)

    # Ensure source citations are preserved cleanly if caller passes them
    if sources:
        has_inline = bool(_CITATION_RE.search(cleaned))
        if not has_inline:
            titles = [str(s.get("title", "")).strip() for s in sources if s.get("title")]
            unique_titles = list(dict.fromkeys(titles))[:4]
            if unique_titles:
                citation_line = "Sources: " + ", ".join(unique_titles)
                cleaned = f"{cleaned.rstrip()}\n\n{citation_line}"

    return cleaned.strip()
