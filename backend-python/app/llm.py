from __future__ import annotations

import base64
from collections.abc import AsyncIterator
from typing import Any

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_groq import ChatGroq

from app.config import settings
from app.schemas import ChatStreamRequest


def build_chat_model(provider: str = "auto", voice_mode: bool = False) -> tuple[BaseChatModel | None, str | None]:
    """Build a LangChain chat model.

    Routing rules (when provider='auto'):
    - Robot voice assistant (`voice_mode=True`): prefers VOICE_BOT_API_KEY / GEMINI_API_KEY.
    - Chatbot (`voice_mode=False`): prefers Groq (`GROQ_API_KEY`, default `openai/gpt-oss-20b`),
      falling back to Gemini if Groq is not configured.
    """
    gemini_key = (settings.voice_bot_api_key() if voice_mode else None) or settings.gemini_api_key()
    groq_key = settings.groq_api_key()

    use_groq = (
        provider == "groq"
        or (provider == "auto" and not voice_mode and bool(groq_key))
        or (provider == "auto" and voice_mode and not gemini_key and bool(groq_key))
    )

    if use_groq:
        if not groq_key:
            return None, "Groq API key is not configured. Add GROQ_API_KEY in backend-python/.env."
        return (
            ChatGroq(
                api_key=groq_key,
                model=settings.groq_model,
                streaming=True,
                temperature=0.4,
            ),
            None,
        )

    if not gemini_key:
        return (
            None,
            "No AI API key is configured. Set GEMINI_API_KEY, GROQ_API_KEY, or VOICE_BOT_API_KEY in backend-python/.env.",
        )

    return (
        ChatGoogleGenerativeAI(
            google_api_key=gemini_key,
            model=settings.gemini_model,
            streaming=True,
            temperature=0.4,
        ),
        None,
    )


def build_langchain_messages(
    req: ChatStreamRequest,
    system_instruction: str,
    allow_multimodal: bool = True,
) -> list[BaseMessage]:
    messages: list[BaseMessage] = [SystemMessage(content=system_instruction)]

    for item in req.history[-10:]:
        content = item.content.strip()
        if not content:
            continue
        if item.role == "user":
            messages.append(HumanMessage(content=content))
        else:
            messages.append(AIMessage(content=content))

    clean_message = req.message.strip()
    att = req.attachment

    if att and allow_multimodal and att.data and att.mime_type.lower().startswith("image/"):
        raw_bytes = base64.b64decode(att.data, validate=True)
        if len(raw_bytes) > 10 * 1024 * 1024:
            raise ValueError("Attachment exceeds the 10 MB limit.")
        prompt_text = clean_message or f'Summarize and explain the attached image "{att.name}".'
        blocks: list[str | dict[str, Any]] = [
            {"type": "text", "text": prompt_text},
            {
                "type": "image_url",
                "image_url": {"url": f"data:{att.mime_type};base64,{att.data}"},
            },
        ]
        messages.append(HumanMessage(content=blocks))
        return messages

    parts: list[str] = []
    if att:
        if att.text_content:
            parts.append(f"Attached document ({att.name}):\n{att.text_content[:20_000]}")
        else:
            parts.append(f"User attached file: {att.name} ({att.mime_type}).")

    if clean_message:
        parts.append(clean_message)
    elif att:
        parts.append(f'Summarize and explain the attached file "{att.name}".')

    messages.append(HumanMessage(content="\n\n".join(parts)))
    return messages


def _extract_text_delta(content: Any) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        chunks: list[str] = []
        for item in content:
            if isinstance(item, str):
                chunks.append(item)
            elif isinstance(item, dict) and item.get("text"):
                chunks.append(str(item["text"]))
        return "".join(chunks)
    return ""


async def stream_langchain_chat(
    model: BaseChatModel,
    messages: list[BaseMessage],
) -> AsyncIterator[str]:
    async for chunk in model.astream(messages):
        delta = _extract_text_delta(getattr(chunk, "content", ""))
        if delta:
            yield delta
