"""Local persistent Vector Database layer for Ziv Think.

Uses FAISS (`IndexFlatIP` / `IndexFlatL2`) automatically when available,
and falls back cleanly to a persistent NumPy float32 flat index on systems
where native FAISS DLLs are blocked by Windows Application Control policy.
"""
