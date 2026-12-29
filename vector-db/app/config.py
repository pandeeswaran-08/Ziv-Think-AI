from __future__ import annotations

import os
from dotenv import load_dotenv

load_dotenv()


class Settings:
    host: str = os.getenv("HOST", "0.0.0.0").strip()
    port: int = int(os.getenv("PORT", "8001"))
    env: str = os.getenv("APP_ENV", "development").strip()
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

    @staticmethod
    def api_key() -> str | None:
        val = os.getenv("VECTOR_DB_API_KEY", "").strip()
        return val or None

    @property
    def allowed_origins(self) -> list[str]:
        raw = os.getenv("ALLOWED_ORIGINS", "http://localhost:8000,http://127.0.0.1:8000")
        return [o.strip().rstrip("/") for o in raw.split(",") if o.strip()]


settings = Settings()
