from __future__ import annotations

import os
from dotenv import load_dotenv

load_dotenv()


def read_env_key(name: str, placeholder: str | None = None) -> str | None:
    value = os.getenv(name, "").strip()
    if not value or (placeholder and value == placeholder):
        return None
    return value


class Settings:
    host: str = os.getenv("HOST", "0.0.0.0").strip()
    port: int = int(os.getenv("PORT", "8000"))
    env: str = os.getenv("NODE_ENV", os.getenv("APP_ENV", "development")).strip()
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip()
    groq_model: str = os.getenv("GROQ_MODEL", "openai/gpt-oss-20b").strip()
    vector_embedding_model: str = os.getenv(
        "VECTOR_EMBEDDING_MODEL",
        "sentence-transformers/all-MiniLM-L6-v2",
    ).strip()
    vector_use_transformer: bool = os.getenv("VECTOR_USE_TRANSFORMER", "false").strip().lower() in {
        "1",
        "true",
        "yes",
    }
    vector_index_dir: str = os.getenv("VECTOR_INDEX_DIR", "").strip()
    vector_default_top_k: int = max(1, min(20, int(os.getenv("VECTOR_DEFAULT_TOP_K", "5"))))
    vector_db_url: str = os.getenv("VECTOR_DB_URL", "").strip().rstrip("/")

    @property
    def allowed_origins(self) -> list[str]:
        raw = os.getenv(
            "ALLOWED_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://10.0.2.2:8000,http://10.0.2.2:3000",
        )
        return [origin.strip().rstrip("/") for origin in raw.split(",") if origin.strip()]

    @property
    def allowed_origin_regex(self) -> str | None:
        val = os.getenv("ALLOWED_ORIGIN_REGEX", "").strip()
        return val or None

    @staticmethod
    def gemini_api_key() -> str | None:
        return read_env_key("GEMINI_API_KEY", "MY_GEMINI_API_KEY")

    @staticmethod
    def voice_bot_api_key() -> str | None:
        return read_env_key("VOICE_BOT_API_KEY")

    @staticmethod
    def groq_api_key() -> str | None:
        return read_env_key("GROQ_API_KEY")

    @staticmethod
    def app_api_key() -> str | None:
        return read_env_key("APP_API_KEY")

    @staticmethod
    def vector_db_api_key() -> str | None:
        return read_env_key("VECTOR_DB_API_KEY")


settings = Settings()
