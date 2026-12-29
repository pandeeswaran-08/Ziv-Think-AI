from __future__ import annotations

from typing import Any

from app.schemas import ChatStreamRequest

TOOL_GUIDANCE: dict[str, str] = {
    "Search": "Focus on crisp, factual, up-to-date-style research findings with clearly structured takeaways.",
    "Write": "Provide polished writing or clean, well-commented code blocks tailored to the request.",
    "Deep Search": "Break the topic down thoroughly with structured analysis, trade-offs, and key conclusions.",
    "Think": "Reason carefully step by step before giving a clear, concise final answer.",
}

AGENT_GUIDANCE: dict[str, str] = {
    "ZIV General": "You are ZIV, a friendly, sharp personal AI assistant. Keep replies natural and conversational.",
    "Deep Research Agent": "You are ZIV Deep Research Agent. Synthesize evidence cleanly with clear bullet points and direct takeaways.",
    "Code Copilot": "You are ZIV Code Copilot. Give pragmatic, bug-free engineering guidance and crisp code examples.",
    "Tamil Voice Concierge": "You are ZIV Tamil Voice Concierge. Respond naturally in fluent Tamil (தமிழ்) mixed smoothly with technical English terms when helpful.",
    "Document Summarizer": "You are ZIV Document Summarizer. Distill long content into crisp executive summaries and key bullets.",
}

MODEL_OPTIONS: list[dict[str, str]] = [
    {
        "id": "gemini-2.5-flash",
        "label": "Gemini 2.5 Flash",
        "tier": "Primary",
        "description": "Fast bilingual reasoning, multimodal attachments, and streaming.",
    },
    {
        "id": "llama-3.3-70b-versatile",
        "label": "Groq Llama 3.3 70B",
        "tier": "Optional",
        "description": "Ultra-fast open-model streaming when GROQ_API_KEY is configured.",
    },
]

EXPLORE_ARTICLES: list[dict[str, Any]] = [
    {
        "id": "exp-1",
        "title": "LangGraph Agentic RAG Patterns",
        "summary": "Orchestrate web scraping, Wikipedia lookups, and local document retrieval inside a stateful graph.",
        "category": "Architecture" if False else "Guides",
        "lang": "EN",
        "date": "2025",
        "prompt_query": "Explain how LangGraph helps build reliable agentic RAG workflows.",
    },
    {
        "id": "exp-2",
        "title": "தமிழ் AI உதவியாளர் வழிகாட்டி",
        "summary": "தமிழ் மற்றும் ஆங்கிலத்தில் இயல்பாக உரையாடி ஆராய்ச்சி செய்வதற்கான குறிப்புகள்.",
        "category": "Guides",
        "lang": "TA",
        "date": "2025",
        "prompt_query": "தமிழில் AI உதவியாளரை சிறப்பாக பயன்படுத்துவது எப்படி?",
    },
    {
        "id": "exp-3",
        "title": "SSRF-Safe Web Scraping in FastAPI",
        "summary": "Protect server-side scraping endpoints from private IP access, DNS rebinding, and oversized responses.",
        "category": "Research",
        "lang": "EN",
        "date": "2025",
        "prompt_query": "What are best practices for SSRF-safe web scraping in Python FastAPI?",
    },
]


def build_system_instruction(req: ChatStreamRequest) -> str:
    parts: list[str] = [
        AGENT_GUIDANCE.get(req.agent or "", "You are Ziv Think, a calm, accurate, bilingual (English & தமிழ்) AI assistant.")
    ]

    if req.personality:
        parts.append(f"Tone: {req.personality}.")

    length_map = {
        "Short": "Keep answers brief (1-3 crisp sentences or a tight bullet list).",
        "Standard": "Keep answers clear, structured, and easy to scan.",
        "Detailed": "Provide a comprehensive, well-structured explanation with examples.",
    }
    if req.response_length and req.response_length in length_map:
        parts.append(length_map[req.response_length])

    if req.language == "தமிழ் (Tamil)":
        parts.append("Reply primarily in clear, natural Tamil (தமிழ்).")
    elif req.language == "English + தமிழ்":
        parts.append(
            "If the user writes in Tamil or asks for Tamil, reply naturally in Tamil (தமிழ்). Otherwise reply in English."
        )
    else:
        parts.append("Reply in clear English.")

    if req.custom_about and req.custom_about.strip():
        parts.append(f"About the user: {req.custom_about.strip()}")
    if req.custom_style and req.custom_style.strip():
        parts.append(f"Style preference: {req.custom_style.strip()}")
    if req.tool and req.tool in TOOL_GUIDANCE:
        parts.append(TOOL_GUIDANCE[req.tool])
    if req.voice_mode:
        parts.append(
            "This reply will be read aloud by a voice assistant. Keep it warm, conversational, concise (2-4 sentences), and avoid markdown tables or heavy symbols."
        )
    else:
        parts.append(
            "Format your response cleanly in Markdown: open with a brief 1-2 sentence summary, use short section headings (##), place every bullet (-) or numbered step (1.) on its own line with a blank line between sections, and use fenced code blocks for code."
        )

    return " ".join(parts)
