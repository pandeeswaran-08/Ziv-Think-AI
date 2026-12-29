from __future__ import annotations

from typing import Any, Literal

import numpy as np

from app.vector_db.embedding_manager import l2_normalize

MetricType = Literal["cosine", "ip", "l2"]


def _try_import_faiss() -> Any:
    try:
        import faiss

        return faiss
    except Exception:
        return None


class IndexManager:
    """Manages a flat vector index (FAISS IndexFlatIP when allowed, NumPy float32 fallback)."""

    def __init__(self, dim: int = 384) -> None:
        self.dim = dim
        self._faiss = _try_import_faiss()
        self.backend: str = "faiss-IndexFlatIP" if self._faiss is not None else "numpy-flat-float32"
        self.vectors: np.ndarray = np.zeros((0, dim), dtype=np.float32)
        self.faiss_index: Any = None
        if self._faiss is not None:
            self.faiss_index = self._faiss.IndexFlatIP(dim)

    @property
    def ntotal(self) -> int:
        return int(self.vectors.shape[0])

    def reset(self, dim: int | None = None) -> None:
        if dim is not None:
            self.dim = dim
        self.vectors = np.zeros((0, self.dim), dtype=np.float32)
        if self._faiss is not None:
            self.faiss_index = self._faiss.IndexFlatIP(self.dim)
        else:
            self.faiss_index = None

    def add(self, new_vectors: np.ndarray) -> None:
        if new_vectors.size == 0:
            return
        arr = l2_normalize(np.asarray(new_vectors, dtype=np.float32))
        if arr.shape[1] != self.dim:
            raise ValueError(f"Embedding dimension mismatch: expected {self.dim}, got {arr.shape[1]}.")
        if self.vectors.shape[0] == 0:
            self.vectors = arr
        else:
            self.vectors = np.vstack([self.vectors, arr])
        if self.faiss_index is not None:
            self.faiss_index.add(arr)

    def load_vectors(self, vectors: np.ndarray) -> None:
        arr = np.asarray(vectors, dtype=np.float32)
        if arr.size == 0:
            self.reset(self.dim)
            return
        if arr.ndim == 1:
            arr = arr.reshape(1, -1)
        self.dim = int(arr.shape[1])
        self.vectors = l2_normalize(arr)
        if self._faiss is not None:
            self.faiss_index = self._faiss.IndexFlatIP(self.dim)
            self.faiss_index.add(self.vectors)

    def keep_indices(self, indices: list[int]) -> None:
        if not indices:
            self.reset(self.dim)
            return
        self.vectors = self.vectors[indices].astype(np.float32)
        if self._faiss is not None:
            self.faiss_index = self._faiss.IndexFlatIP(self.dim)
            self.faiss_index.add(self.vectors)

    def search(
        self,
        query_vector: np.ndarray,
        top_k: int = 5,
        metric: MetricType = "cosine",
    ) -> list[tuple[int, float]]:
        if self.ntotal == 0 or top_k <= 0:
            return []

        k = min(top_k, self.ntotal)
        q = np.asarray(query_vector, dtype=np.float32).reshape(1, -1)
        if q.shape[1] != self.dim:
            raise ValueError(f"Query vector dimension mismatch: expected {self.dim}, got {q.shape[1]}.")

        if metric in {"cosine", "ip"}:
            qn = l2_normalize(q) if metric == "cosine" else q
            if self.faiss_index is not None and metric == "cosine":
                scores, indices = self.faiss_index.search(qn, k)
                return [
                    (int(idx), float(score))
                    for idx, score in zip(indices[0], scores[0])
                    if idx >= 0
                ]
            # Exact matrix multiply inner product (vectors are L2-normalized -> cosine similarity)
            sims = (self.vectors @ qn.T).reshape(-1)
            top_idx = np.argsort(-sims)[:k]
            return [(int(i), float(sims[i])) for i in top_idx]

        # L2 distance (smaller is better -> convert to similarity-friendly return or raw distance)
        qn = l2_normalize(q)
        diffs = self.vectors - qn
        dists = np.linalg.norm(diffs, axis=1)
        top_idx = np.argsort(dists)[:k]
        return [(int(i), float(dists[i])) for i in top_idx]
