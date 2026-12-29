from __future__ import annotations

import csv
import io
import json
import zipfile
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from bs4 import BeautifulSoup

from app.nlp.preprocessing import clean_text

SUPPORTED_EXTENSIONS: frozenset[str] = frozenset(
    {".pdf", ".docx", ".txt", ".md", ".csv", ".json", ".html", ".htm", ".log"}
)
MAX_UPLOAD_BYTES = 15 * 1024 * 1024  # 15 MB safety cap for 8GB RAM laptops


@dataclass
class LoadedPage:
    page_number: int
    text: str
    metadata: dict[str, Any] = field(default_factory=dict)


def _decode_bytes(data: bytes) -> str:
    for enc in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    return data.decode("utf-8", errors="replace")


def _load_pdf_bytes(data: bytes, filename: str) -> list[LoadedPage]:
    try:
        from pypdf import PdfReader
    except ImportError as exc:
        raise ValueError(
            f"Cannot parse PDF '{filename}': install 'pypdf' (pip install pypdf) or upload TXT/DOCX/MD."
        ) from exc

    reader = PdfReader(io.BytesIO(data))
    pages: list[LoadedPage] = []
    for idx, page in enumerate(reader.pages, start=1):
        raw = page.extract_text() or ""
        cleaned = clean_text(raw, lowercase=False, strip_html=False)
        if cleaned:
            pages.append(
                LoadedPage(
                    page_number=idx,
                    text=cleaned,
                    metadata={"total_pages": len(reader.pages), "format": "pdf"},
                )
            )
    if not pages:
        raise ValueError(f"PDF '{filename}' contains no extractable text (may be scanned image).")
    return pages


def _load_docx_bytes(data: bytes, filename: str) -> list[LoadedPage]:
    # Prefer python-docx when installed; fall back to pure-stdlib ZIP + XML extraction
    try:
        import docx  # type: ignore[import-untyped]

        document = docx.Document(io.BytesIO(data))
        parts: list[str] = [p.text.strip() for p in document.paragraphs if p.text and p.text.strip()]
        for table in document.tables:
            for row in table.rows:
                cells = [c.text.strip() for c in row.cells if c.text and c.text.strip()]
                if cells:
                    parts.append(" | ".join(cells))
        combined = clean_text("\n\n".join(parts), lowercase=False, strip_html=False)
        if not combined:
            raise ValueError(f"DOCX '{filename}' contains no extractable text.")
        return [LoadedPage(page_number=1, text=combined, metadata={"format": "docx"})]
    except ImportError:
        pass

    try:
        with zipfile.ZipFile(io.BytesIO(data)) as zf:
            xml_bytes = zf.read("word/document.xml")
    except Exception as exc:
        raise ValueError(f"Invalid DOCX file '{filename}'.") from exc

    root = ET.fromstring(xml_bytes)
    ns_w = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
    paragraphs: list[str] = []
    for para in root.iter(f"{ns_w}p"):
        texts = [node.text for node in para.iter(f"{ns_w}t") if node.text]
        line = "".join(texts).strip()
        if line:
            paragraphs.append(line)

    combined = clean_text("\n\n".join(paragraphs), lowercase=False, strip_html=False)
    if not combined:
        raise ValueError(f"DOCX '{filename}' contains no extractable text.")
    return [LoadedPage(page_number=1, text=combined, metadata={"format": "docx"})]


def _load_csv_bytes(data: bytes) -> list[LoadedPage]:
    raw = _decode_bytes(data)
    reader = csv.reader(io.StringIO(raw))
    lines = [" | ".join(cell.strip() for cell in row) for row in reader if any(c.strip() for c in row)]
    cleaned = clean_text("\n".join(lines), lowercase=False, strip_html=False)
    return [LoadedPage(page_number=1, text=cleaned, metadata={"format": "csv"})] if cleaned else []


def _load_json_bytes(data: bytes) -> list[LoadedPage]:
    raw = _decode_bytes(data)
    try:
        parsed = json.loads(raw)
        formatted = json.dumps(parsed, ensure_ascii=False, indent=2)
    except json.JSONDecodeError:
        formatted = raw
    cleaned = clean_text(formatted, lowercase=False, strip_html=False)
    return [LoadedPage(page_number=1, text=cleaned, metadata={"format": "json"})] if cleaned else []


def _load_html_bytes(data: bytes) -> list[LoadedPage]:
    raw = _decode_bytes(data)
    soup = BeautifulSoup(raw, "lxml")
    for tag in soup(["script", "style", "noscript"]):
        tag.decompose()
    text = soup.get_text(separator="\n")
    cleaned = clean_text(text, lowercase=False, strip_html=False)
    return [LoadedPage(page_number=1, text=cleaned, metadata={"format": "html"})] if cleaned else []


def load_document_bytes(filename: str, data: bytes) -> list[LoadedPage]:
    """Extract cleaned, page-aware text from supported document bytes."""
    if not data:
        raise ValueError(f"Uploaded file '{filename}' is empty.")
    if len(data) > MAX_UPLOAD_BYTES:
        raise ValueError(f"File '{filename}' exceeds the 15 MB limit.")

    ext = Path(filename).suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS:
        supported = ", ".join(sorted(SUPPORTED_EXTENSIONS))
        raise ValueError(f"Unsupported file format '{ext or 'unknown'}'. Supported: {supported}")

    if ext == ".pdf":
        return _load_pdf_bytes(data, filename)
    if ext == ".docx":
        return _load_docx_bytes(data, filename)
    if ext == ".csv":
        pages = _load_csv_bytes(data)
    elif ext == ".json":
        pages = _load_json_bytes(data)
    elif ext in {".html", ".htm"}:
        pages = _load_html_bytes(data)
    else:
        cleaned = clean_text(_decode_bytes(data), lowercase=False, strip_html=False)
        pages = [LoadedPage(page_number=1, text=cleaned, metadata={"format": ext.lstrip(".") or "txt"})] if cleaned else []

    if not pages:
        raise ValueError(f"No readable text found in '{filename}'.")
    return pages


def load_document_file(path: str | Path) -> list[LoadedPage]:
    """Load a supported document from a local filesystem path."""
    p = Path(path)
    if not p.exists() or not p.is_file():
        raise FileNotFoundError(f"Document file not found: {p}")
    return load_document_bytes(p.name, p.read_bytes())
