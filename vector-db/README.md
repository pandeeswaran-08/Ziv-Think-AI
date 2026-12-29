# Ziv Think — Standalone Vector Database Service

Independent, CPU-first persistent Vector Database microservice (`FAISS IndexFlatIP` when allowed, automatic `NumPy float32` flat fallback) designed to run either locally (`http://127.0.0.1:8001`) or as a separate Render Web Service (`ziv-think-db`).

## Endpoints
- `GET /health` — health check, index backend, chunk/doc counts, RAM MB
- `GET /stats` — detailed index stats, embedding model info, backups, indexed documents
- `GET /documents` — list indexed documents
- `POST /add` — add text document with metadata & duplicate detection
- `POST /add-pages` — add multi-page document preserving `page_number` per chunk
- `POST /search` — `cosine`, `ip`, `l2` similarity search with threshold & metadata filtering
- `POST /update` — replace chunks cleanly without duplicates
- `DELETE /delete/{document_id}` — remove document & rebuild index
- `POST /reindex` — re-embed stored chunks
- `POST /backup` / `POST /restore` / `POST /clear`

## Run Locally
```powershell
cd vector-db
..\backend-python\.venv\Scripts\python.exe -m uvicorn main:app --host 0.0.0.0 --port 8001 --reload
```
