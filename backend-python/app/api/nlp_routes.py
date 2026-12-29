from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from app.nlp.intent_detection import detect_intent
from app.nlp.language_detector import detect_language
from app.nlp.ner import extract_entities
from app.nlp.postprocessing import postprocess_response
from app.nlp.preprocessing import preprocess_text
from app.nlp.query_rewriter import rewrite_query
from app.nlp.query_understanding import understand_query
from app.nlp.semantic_analysis import analyze_similarity
from app.nlp.summarizer import extractive_summarize, summarize_documents
from app.nlp.tokenizer import estimate_tokens

router = APIRouter(prefix="/api/nlp", tags=["NLP"])


class _NlpBase(BaseModel):
    model_config = ConfigDict(populate_by_name=True)


class PreprocessRequest(_NlpBase):
    text: str = Field(min_length=1, max_length=60_000)
    remove_stopwords: bool = Field(default=True, alias="removeStopwords")
    lemmatize: bool = True
    stem: bool = False
    lowercase: bool = True


class TextRequest(_NlpBase):
    text: str = Field(min_length=1, max_length=60_000)


class NerRequest(_NlpBase):
    text: str = Field(min_length=1, max_length=60_000)
    custom_terms: list[str] | None = Field(default=None, alias="customTerms")


class RewriteRequest(_NlpBase):
    query: str = Field(min_length=1, max_length=4_000)
    history: list[dict[str, str]] | None = None
    max_expansions: int = Field(default=3, ge=0, le=8, alias="maxExpansions")


class AnalyzeRequest(_NlpBase):
    text: str = Field(min_length=1, max_length=60_000)
    candidates: list[str] | None = None


class SummarizeRequest(_NlpBase):
    text: str | None = Field(default=None, max_length=60_000)
    documents: list[dict[str, str]] | None = None
    max_sentences: int = Field(default=3, ge=1, le=10, alias="maxSentences")


class PostprocessRequest(_NlpBase):
    text: str = Field(min_length=1, max_length=60_000)
    sources: list[dict[str, Any]] | None = None
    dedupe_sentences: bool = Field(default=True, alias="dedupeSentences")


@router.post("/preprocess")
async def api_preprocess(body: PreprocessRequest) -> dict[str, Any]:
    return preprocess_text(
        body.text,
        remove_stopwords=body.remove_stopwords,
        lemmatize=body.lemmatize,
        stem=body.stem,
        lowercase=body.lowercase,
    )


@router.post("/detect-language")
async def api_detect_language(body: TextRequest) -> dict[str, Any]:
    return detect_language(body.text)


@router.post("/extract-entities")
async def api_extract_entities(body: NerRequest) -> dict[str, Any]:
    return extract_entities(body.text, custom_terms=body.custom_terms)


@router.post("/detect-intent")
async def api_detect_intent(body: TextRequest) -> dict[str, Any]:
    return detect_intent(body.text)


@router.post("/rewrite-query")
async def api_rewrite_query(body: RewriteRequest) -> dict[str, Any]:
    return rewrite_query(
        body.query,
        history=body.history,
        max_expansions=body.max_expansions,
    )


@router.post("/analyze-text")
async def api_analyze_text(body: AnalyzeRequest) -> dict[str, Any]:
    understanding = understand_query(body.text)
    tokens = estimate_tokens(body.text)
    similarity = analyze_similarity(body.text, body.candidates) if body.candidates else []
    return {
        **understanding,
        "tokens": tokens,
        "semanticMatches": similarity,
    }


@router.post("/summarize")
async def api_summarize(body: SummarizeRequest) -> dict[str, Any]:
    if body.documents:
        return summarize_documents(body.documents, max_sentences=body.max_sentences)
    if body.text and body.text.strip():
        return extractive_summarize(body.text, max_sentences=body.max_sentences)
    raise HTTPException(status_code=400, detail="Provide either 'text' or 'documents'.")


@router.post("/postprocess")
async def api_postprocess(body: PostprocessRequest) -> dict[str, Any]:
    return {
        "cleaned": postprocess_response(
            body.text,
            sources=body.sources,
            dedupe_sentences=body.dedupe_sentences,
        )
    }
