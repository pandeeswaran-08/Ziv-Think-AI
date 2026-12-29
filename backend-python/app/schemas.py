from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class _ApiModel(BaseModel):
    model_config = ConfigDict(populate_by_name=True)


class HistoryMessage(_ApiModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=16_000)


class AttachmentPayload(_ApiModel):
    name: str = Field(min_length=1, max_length=255)
    mime_type: str = Field(default="application/octet-stream", alias="mimeType", max_length=120)
    data: str | None = Field(default=None, max_length=14_000_000)
    text_content: str | None = Field(default=None, alias="textContent", max_length=40_000)

    @field_validator("name")
    @classmethod
    def sanitize_name(cls, value: str) -> str:
        cleaned = value.replace("\\", "/").split("/")[-1].strip()
        if not cleaned:
            raise ValueError("Attachment name cannot be empty.")
        return "".join(ch for ch in cleaned if ord(ch) >= 32)[:255]


class ChatStreamRequest(_ApiModel):
    message: str = Field(default="", max_length=16_000)
    history: list[HistoryMessage] = Field(default_factory=list, max_length=20)
    tool: str | None = Field(default=None, max_length=64)
    agent: str | None = Field(default=None, max_length=80)
    personality: str | None = Field(default="Balanced", max_length=64)
    response_length: str | None = Field(default="Standard", alias="responseLength", max_length=32)
    language: str | None = Field(default="English + தமிழ்", max_length=64)
    custom_about: str | None = Field(default=None, alias="customAbout", max_length=2_000)
    custom_style: str | None = Field(default=None, alias="customStyle", max_length=2_000)
    attachment: AttachmentPayload | None = None
    voice_mode: bool = Field(default=False, alias="voiceMode")
    provider: Literal["auto", "gemini", "groq"] = "auto"
    document_rag: bool = Field(default=True, alias="documentRag")


class ScrapeRequest(_ApiModel):
    url: str = Field(min_length=4, max_length=2048)


class RagIngestRequest(_ApiModel):
    id: str | None = Field(default=None, max_length=120)
    title: str = Field(min_length=1, max_length=180)
    text: str = Field(min_length=1, max_length=60_000)
    source_type: Literal["upload", "web", "wikipedia"] = Field(default="upload", alias="sourceType")
    url: str | None = Field(default=None, max_length=2048)


class RagQueryRequest(_ApiModel):
    query: str = Field(min_length=1, max_length=2000)
    tool: str | None = Field(default=None, max_length=64)
    language: str | None = Field(default=None, max_length=64)
    enable_docs: bool = Field(default=True, alias="enableDocs")
    enable_wikipedia: bool = Field(default=True, alias="enableWikipedia")


class ExploreArticleOut(_ApiModel):
    id: str
    title: str
    summary: str
    category: Literal["Web", "Articles", "Research", "Guides"]
    lang: Literal["EN", "TA"]
    date: str
    prompt_query: str


class ModelOptionOut(_ApiModel):
    id: str
    label: str
    tier: str
    description: str
