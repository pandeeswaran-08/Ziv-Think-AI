# Ziv Think — Standalone Vector Database Service

Independent, CPU-first persistent Vector Database microservice supporting **Supabase Postgres + `pgvector`** (recommended for cloud deploys on Render free tier) as well as automatic **local `FAISS IndexFlatIP` / `NumPy float32`** fallback when offline or unconfigured.

## Endpoints
- `GET /health` — health check, active backend (`supabase-pgvector`, `faiss-IndexFlatIP`, or `numpy-flat-float32`), schema status, chunk/doc counts, RAM MB
- `GET /stats` — detailed index stats, embedding model info, backups, indexed documents
- `GET /documents` — list indexed documents
- `POST /add` — add text document with metadata & duplicate detection
- `POST /add-pages` — add multi-page document preserving `page_number` per chunk
- `POST /search` — `cosine`, `ip`, `l2` similarity search with threshold & metadata filtering
- `POST /update` — replace chunks cleanly without duplicates
- `DELETE /delete/{document_id}` — remove document & cascade chunks
- `POST /reindex` — re-embed stored chunks
- `POST /backup` / `POST /restore` / `POST /clear`

## Supabase `pgvector` Setup
1. Open your Supabase project's **SQL Editor** and run [`supabase_schema.sql`](./supabase_schema.sql) once.
2. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `vector-db/.env` (local) or Render (`ziv-think-db` environment variables).

## Run Locally
```powershell
cd vector-db
..\backend-python\.venv\Scripts\python.exe -m uvicorn main:app --host 0.0.0.0 --port 8001 --reload
```
