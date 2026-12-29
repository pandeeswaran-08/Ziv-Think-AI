from __future__ import annotations

import re
from typing import Any

from app.nlp.intent_detection import detect_intent
from app.nlp.language_detector import detect_language
from app.nlp.ner import extract_entities
from app.nlp.preprocessing import clean_text, preprocess_text
from app.nlp.text_classifier import classify_text

_FOLLOW_UP_PRONOUNS = re.compile(r"\b(it|its|that|this|they|them|their|those|these|more about it|above|previous)\b", re.IGNORECASE)


def understand_query(query: str, history: list[dict[str, str]] | None = None) -> dict[str, Any]:
    """Analyze a query for language, intent, entities, ambiguity, and follow-up context."""
    cleaned = clean_text(query)
    preprocessed = preprocess_text(cleaned, remove_stopwords=True, lemmatize=True)
    lang_info = detect_language(cleaned)
    intent_info = detect_intent(cleaned)
    entity_info = extract_entities(cleaned)
    class_info = classify_text(cleaned)

    words = cleaned.split()
    is_follow_up = bool(
        history
        and len(history) > 0
        and (bool(_FOLLOW_UP_PRONOUNS.search(cleaned)) or (len(words) <= 4 and intent_info["intent"] != "conversational"))
    )

    ambiguity_reasons: list[str] = []
    if len(words) <= 2 and intent_info["intent"] != "conversational":
        ambiguity_reasons.append("Query is very short.")
    if is_follow_up and not history:
        ambiguity_reasons.append("Contains unresolved pronoun reference.")

    is_ambiguous = len(ambiguity_reasons) > 0

    return {
        "query": query,
        "cleaned": cleaned,
        "keywords": preprocessed["tokens"],
        "language": lang_info,
        "intent": intent_info,
        "entities": entity_info["entities"],
        "classification": class_info,
        "isFollowUp": is_follow_up,
        "isAmbiguous": is_ambiguous,
        "ambiguityReasons": ambiguity_reasons,
    }
