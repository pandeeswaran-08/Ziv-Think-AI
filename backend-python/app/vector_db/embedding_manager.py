from __future__ import annotations

import hashlib
import threading
from collections import OrderedDict
from typing import Any

import numpy as np

from app.config import settings
from app.nlp.preprocessing import preprocess_text

DEFAULT_DIM = 384
QUERY_CACHE_SIZE = 256


def l2_normalize(vectors: np.ndarray) -> np.ndarray:
    """L2-normalize a 2D float32 matrix so Inner Product == Cosine Similarity."""
    arr = np.asarray(vectors, dtype=np.float32)
    if arr.ndim == 1:
        arr = arr.reshape(1, -1)
    norms = np.linalg.norm(arr, axis=1, keepdims=True)
    norms = np.where(norms == 0.0, 1.0, norms)
    return (arr / norms).astype(np.float32)


def _signed_hash_features(text: str, dim: int) -> np.ndarray:
    """Lightweight deterministic dense float32 embedding (EN + TA, word + char n-grams)."""
    vec = np.zeros(dim, dtype=np.float32)
    preprocessed = preprocess_text(text, remove_stopwords=True, lemmatize=True)
    tokens: list[str] = preprocessed["tokens"]
    cleaned = preprocessed["cleaned"]

    # Word features (weight 1.0)
    for tok in tokens:
        digest = hashlib.blake2b(f"w:{tok}".encode("utf-8"), digest_size=8).digest()
        h = int.from_bytes(digest[:4], "little")
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        vec[h % dim] += sign * 1.0

    # Bigram features (weight 0.6)
    for i in range(len(tokens) - 1):
        bg = f"{tokens[i]}_{tokens[i + 1]}"
        digest = hashlib.blake2b(f"b:{bg}".encode("utf-8"), digest_size=8).digest()
        h = int.from_bytes(digest[:4], "little")
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        vec[h % dim] += sign * 0.6

    # Character 3-4 n-grams for fuzzy + Tamil script similarity (weight 0.25)
    compact = " ".join(cleaned.split())[:600]
    for n in (3, 4):
        if len(compact) < n:
            continue
        for i in range(0, len(compact) - n + 1, 2):
            gram = compact[i : i + n]
            if not gram.strip():
                continue
            digest = hashlib.blake2b(f"c:{gram}".encode("utf-8"), digest_size=8).digest()
            h = int.from_bytes(digest[:4], "little")
            sign = 1.0 if (digest[4] & 1) == 0 else -1.0
            vec[h % dim] += sign * 0.25

    norm = float(np.linalg.norm(vec))
    if norm > 0.0:
        vec /= norm
    return vec


class EmbeddingManager:
    """CPU-first, lazy-loading, cached embedding manager (EN + TA compatible)."""

    def __init__(
        self,
        dim: int = DEFAULT_DIM,
        prefer_transformer: bool | None = None,
        model_name: str | None = None,
    ) -> None:
        self.dim = dim
        self.prefer_transformer = (
            settings.vector_use_transformer if prefer_transformer is None else prefer_transformer
        )
        self.model_name = model_name or settings.vector_embedding_model
        self._st_model: Any = None
        self._lock = threading.Lock()
        self._active_backend = "local-hash-384"
        self._fallback_reason: str | None = (
            None if self.prefer_transformer else "CPU-light mode (VECTOR_USE_TRANSFORMER=false)"
        )
        self._query_cache: OrderedDict[str, np.ndarray] = OrderedDict()

    @property
    def _is_e5_model(self) -> bool:
        return "e5" in self.model_name.lower() and self._st_model is not None

    def _try_load_transformer(self) -> Any:
        if not self.prefer_transformer:
            return None
        if self._st_model is not None:
            return self._st_model
        with self._lock:
            if self._st_model is not None:
                return self._st_model
            try:
                from sentence_transformers import SentenceTransformer

                self._st_model = SentenceTransformer(self.model_name, device="cpu")
                self.dim = int(self._st_model.get_sentence_embedding_dimension())
                self._active_backend = self.model_name
                self._fallback_reason = None
                self._query_cache.clear()
                return self._st_model
            except Exception as exc:
                self.prefer_transformer = False
                self._active_backend = "local-hash-384"
                self._fallback_reason = f"{type(exc).__name__}: {str(exc)[:120]}"
                return None

    def embed_texts(self, texts: list[str], batch_size: int = 32, is_query: bool = False) -> np.ndarray:
        if not texts:
            return np.zeros((0, self.dim), dtype=np.float32)

        model = self._try_load_transformer()
        if model is not None:
            prepared = texts
            if self._is_e5_model:
                prefix = "query: " if is_query else "passage: "
                prepared = [t if t.startswith(prefix) else f"{prefix}{t}" for t in texts]
            emb = model.encode(
                prepared,
                batch_size=batch_size,
                normalize_embeddings=True,
                convert_to_numpy=True,
                show_progress_bar=False,
            )
            return np.asarray(emb, dtype=np.float32)

        rows = [_signed_hash_features(t, self.dim) for t in texts]
        return l2_normalize(np.vstack(rows))

    def embed_query(self, query: str) -> np.ndarray:
        key = f"{self._active_backend}:{query.strip()}"
        with self._lock:
            cached = self._query_cache.get(key)
            if cached is not None:
                self._query_cache.move_to_end(key)
                return cached
        vec = self.embed_texts([query], is_query=True)[0]
        with self._lock:
            self._query_cache[key] = vec
            if len(self._query_cache) > QUERY_CACHE_SIZE:
                self._query_cache.popitem(last=False)
        return vec

    def clear_cache(self) -> None:
        with self._lock:
            self._query_cache.clear()

    def info(self) -> dict[str, Any]:
        return {
            "backend": self._active_backend,
            "configuredModel": self.model_name,
            "dimension": self.dim,
            "device": "cpu",
            "normalized": True,
            "multilingualSupport": True,
            "e5PrefixEnabled": self._is_e5_model,
            "cacheEntries": len(self._query_cache),
            "paidApiRequired": False,
            "fallbackReason": self._fallback_reason,
        }
