# Ziv Think

Bilingual (**English & Tamil**) AI assistant workspace featuring a **React 19 + Vite frontend**, a **Python FastAPI + LangChain + LangGraph + NLP + Local Vector DB backend**, and a **native Kotlin + Jetpack Compose Android app**.

## Project Structure

```text
ziv-think/
├── frontend/             # React 19 + Vite + Tailwind CSS v4 web app (Vercel ready)
├── backend-python/       # FastAPI + LangChain + LangGraph + NLP + Hybrid RAG API (Render ready)
├── vector-db/            # Standalone persistent Vector Database microservice (Render ready)
├── android-kotlin/       # Native Android Kotlin + Jetpack Compose app (Material 3)
├── render.yaml           # Render 2-service Blueprint (ziv-think-db + ziv-think-api)
├── package.json          # Convenience scripts for frontend, backend & DB dev/build
└── README.md
```

## Key Features

- **Bilingual AI Chat (EN / தமிழ்):** SSE streaming replies via LangChain (`ChatGroq` / `ChatGoogleGenerativeAI`), collapsible Thinking Rail with RAG & Wikipedia steps, Morphing InputSwitch prompt box with mode switching (`Chat`, `Search`, `Write`, `Deep Search`, `Think`), and Web Speech API voice input.
- **ZIV Robot Assistant:** Animated mascot stage with voice recognition, Text-to-Speech (English & Tamil), and selectable agent personas.
- **Persistent Local Vector Database & Hybrid RAG:**
  - CPU-first, low-RAM persistent index (`FAISS IndexFlatIP` when allowed, automatic `NumPy float32` flat fallback).
  - Multi-format document loader (`.pdf`, `.docx` with stdlib fallback, `.txt`, `.md`, `.csv`, `.json`, `.html`).
  - Hybrid **Vector DB Cosine + BM25 + TF-IDF** retrieval with Reciprocal Rank Fusion (RRF), reranking, and source citations.
  - Full `/api/vector/*` management API (`add`, `upload`, `search`, `update`, `delete`, `reindex`, `documents`, `stats`, `health`, `backup`, `restore`, `clear`) and a clean **Search Index** UI inside **Library**.
- **Lightweight NLP Layer (`backend-python/app/nlp/`):** English/Tamil preprocessing, Unicode NFC normalization, language & intent detection, NER, query rewriting, TF-IDF similarity, and extractive summarization.
- **Account & Settings:** Theme toggle (Light/Dark), 6 accent palettes, editable profile (Name + Email with validation), active device management, and chat history controls.

---

## Cloud Deployment (Render + Vercel)

### 1. Deploy Split Vector DB + Backend on Render (`render.yaml`)
1. Go to **Render Dashboard → New + → Blueprint** and connect your repository.
2. Render creates **two independent services** from `render.yaml`:
   - **`ziv-think-db`** (`rootDir: vector-db`, port `$PORT`): standalone Vector DB microservice (`/health`, `/stats`, `/add`, `/add-pages`, `/search`, `/update`, `/delete`, `/reindex`, `/backup`, `/restore`).
   - **`ziv-think-api`** (`rootDir: backend-python`, port `$PORT`): main FastAPI + LangChain + LangGraph + NLP API.
3. Add environment variables in Render:
   - On **`ziv-think-db`**: set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (after running `vector-db/supabase_schema.sql` once in Supabase SQL Editor for persistent `pgvector` storage on free tier), plus optional `VECTOR_DB_API_KEY`. If not using Postgres/`pgvector`, attach a Render Persistent Disk at `/var/data` and set `VECTOR_INDEX_DIR=/var/data/vector_index`.
   - On **`ziv-think-api`**: set `GEMINI_API_KEY` (and/or `GROQ_API_KEY`, `VOICE_BOT_API_KEY`), set `VECTOR_DB_URL` to your deployed `ziv-think-db` URL (e.g. `https://ziv-think-db.onrender.com`), matching `VECTOR_DB_API_KEY`, and `ALLOWED_ORIGINS` to your Vercel URL.
   *(Tip: Leaving `VECTOR_DB_URL` blank makes `backend-python/` run in embedded single-service mode automatically.)*

### 2. Deploy Web Frontend on Vercel (`frontend/vercel.json`)
1. Go to **Vercel Dashboard → Add New → Project** and import your repository.
2. Set **Root Directory** to **`frontend`** (Vercel automatically picks up `frontend/vercel.json`).
3. Add Environment Variable in Vercel:
   - `VITE_API_BASE_URL` = your live Render backend URL (e.g. `https://ziv-think-api.onrender.com`, without trailing slash)
4. Click **Deploy**.
5. Copy the live Vercel URL and add it to `ALLOWED_ORIGINS` on Render if your Vercel subdomain doesn't match `ALLOWED_ORIGIN_REGEX`.

---

## Quick Start (Windows 11 Local Dev)

### 1. Backend Setup (Python 3.11)
```powershell
cd backend-python
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
copy .env.example .env
# Add GEMINI_API_KEY and/or GROQ_API_KEY in backend-python/.env
```

### 2. Frontend Setup (React + Vite)
```powershell
npm run install:frontend
```

### 3. Run in Development
```powershell
# Optional Terminal 1 — Standalone Vector DB (http://localhost:8001, docs: /docs)
# (Only needed if VECTOR_DB_URL=http://127.0.0.1:8001 is set in backend-python/.env)
npm run dev:db

# Terminal 2 — FastAPI backend (http://localhost:8000, Swagger: /docs)
npm run dev:backend

# Terminal 3 — React frontend (http://localhost:5173)
npm run dev:frontend
```

### 4. Android App (`android-kotlin/`)
- **Local Debug APK:** `android-kotlin/app/build/outputs/apk/debug/app-debug.apk`
- **Build Command (Windows 11):**
  ```powershell
  cd android-kotlin
  gradle --no-daemon testDebugUnitTest :app:assembleDebug
  ```
- Open `android-kotlin/` in **Android Studio** to run on an Android device or emulator (`minSdk 26`, `targetSdk 35`). Put `ZIV_SUPABASE_URL` and `ZIV_SUPABASE_KEY` in `android-kotlin/local.properties` (git-ignored) and update `API_BASE_URL` in `android-kotlin/app/build.gradle.kts` to your Render HTTPS URL before shipping.

---

## Verification Tests

```powershell
# Standalone Vector DB service + Supabase pgvector adapter tests
backend-python\.venv\Scripts\python.exe vector-db\test_vector_service.py

# Split Backend <-> Vector DB end-to-end integration tests
backend-python\.venv\Scripts\python.exe backend-python\test_split_integration.py

# Vector DB, loaders, Hybrid RAG & FastAPI endpoint tests
backend-python\.venv\Scripts\python.exe backend-python\test_vector_db.py

# Lightweight NLP module tests
backend-python\.venv\Scripts\python.exe backend-python\test_nlp.py

# Android unit tests
gradle --no-daemon -p android-kotlin testDebugUnitTest

# Frontend TypeScript check & production build
npm run lint:frontend
npm run build:frontend
```

---

## Security Notes

- API keys (`.env`) are git-ignored and never hardcoded.
- Web scraper includes SSRF protection blocking localhost and private LAN IP ranges.
- Android release builds enforce HTTPS via `network_security_config.xml` and disable automatic cloud backups (`android:allowBackup="false"`).
- Optional `APP_API_KEY` protects backend write/chat/vector endpoints via `Authorization: Bearer` or `X-API-Key`.
