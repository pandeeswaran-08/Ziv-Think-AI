from __future__ import annotations

import json
import shutil
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np


class VectorPersistence:
    """Handles local disk persistence, backup, and restoration for the vector index."""

    def __init__(self, base_dir: str | Path) -> None:
        self.base_dir = Path(base_dir)
        self.vectors_path = self.base_dir / "vectors.npy"
        self.faiss_path = self.base_dir / "index.faiss"
        self.metadata_path = self.base_dir / "metadata.json"
        self.backups_dir = self.base_dir / "backups"

    def ensure_dir(self) -> None:
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def save(
        self,
        vectors: np.ndarray,
        metadata: dict[str, Any],
        faiss_index: Any = None,
    ) -> None:
        self.ensure_dir()
        # Atomic NumPy save (always works across Python/OS environments)
        tmp_vec = self.base_dir / "vectors.tmp.npy"
        np.save(tmp_vec, np.asarray(vectors, dtype=np.float32))
        tmp_vec.replace(self.vectors_path)

        # Optional FAISS binary index save when FAISS is active
        if faiss_index is not None:
            try:
                import faiss

                tmp_faiss = self.base_dir / "index.tmp.faiss"
                faiss.write_index(faiss_index, str(tmp_faiss))
                tmp_faiss.replace(self.faiss_path)
            except Exception:
                pass

        # Atomic JSON metadata save
        tmp_meta = self.base_dir / "metadata.tmp.json"
        tmp_meta.write_text(json.dumps(metadata, ensure_ascii=False, indent=2), encoding="utf-8")
        tmp_meta.replace(self.metadata_path)

    def load(self) -> tuple[np.ndarray | None, dict[str, Any] | None]:
        if not self.vectors_path.exists() or not self.metadata_path.exists():
            return None, None
        try:
            vectors = np.load(self.vectors_path).astype(np.float32)
            metadata = json.loads(self.metadata_path.read_text(encoding="utf-8"))
            return vectors, metadata
        except Exception:
            return None, None

    def _safe_name(self, raw: str) -> str:
        cleaned = "".join(ch for ch in (raw or "").strip() if ch.isalnum() or ch in "-_.")
        if not cleaned or cleaned in {".", ".."} or ".." in cleaned:
            raise ValueError("Invalid backup name.")
        return cleaned[:80]

    def backup(self, label: str | None = None) -> dict[str, Any]:
        self.ensure_dir()
        self.backups_dir.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        safe_label = self._safe_name(label) if label and label.strip() else None
        name = f"{stamp}_{safe_label}" if safe_label else stamp
        target = (self.backups_dir / name).resolve()
        if self.backups_dir.resolve() not in target.parents:
            raise ValueError("Invalid backup path.")
        target.mkdir(parents=True, exist_ok=True)
        copied: list[str] = []
        for path in (self.vectors_path, self.faiss_path, self.metadata_path):
            if path.exists():
                shutil.copy2(path, target / path.name)
                copied.append(path.name)
        return {"backupName": name, "path": str(target), "files": copied}

    def restore(self, backup_name: str) -> bool:
        try:
            safe = self._safe_name(backup_name)
        except ValueError:
            return False
        source = (self.backups_dir / safe).resolve()
        if self.backups_dir.resolve() not in source.parents:
            return False
        if not source.exists() or not source.is_dir():
            return False
        self.ensure_dir()
        restored_any = False
        for fname in ("vectors.npy", "index.faiss", "metadata.json"):
            src_file = source / fname
            if src_file.exists():
                shutil.copy2(src_file, self.base_dir / fname)
                restored_any = True
        return restored_any

    def list_backups(self) -> list[str]:
        if not self.backups_dir.exists():
            return []
        return sorted([p.name for p in self.backups_dir.iterdir() if p.is_dir()], reverse=True)

    def clear_files(self) -> None:
        for path in (self.vectors_path, self.faiss_path, self.metadata_path):
            if path.exists():
                path.unlink()
