# Ziv Think

Bilingual (**English & Tamil**) AI assistant workspace featuring a **React 19 + Vite frontend**, a **Python FastAPI + LangChain + LangGraph + NLP + Local Vector DB backend**, and a **native Kotlin + Jetpack Compose Android app**.

## Project Structure

```text
ziv-think/
├── frontend/             # React 19 + Vite + Tailwind CSS v4 web app (http://localhost:5173)
├── backend-python/       # FastAPI + LangChain + LangGraph + NLP + Local Vector DB (http://localhost:8000)
├── android-kotlin/       # Native Android Kotlin + Jetpack Compose app (Material 3)
├── .github/workflows/    # GitHub Actions CI for automated Android APK builds & Releases
├── package.json          # Convenience scripts for frontend & backend dev/build
└── README.md
```

## Key Features

- **Bilingual AI Chat (EN / தமிழ்):** SSE streaming replies via LangChain (`ChatGroq` / `ChatGoogleGenerativeAI`), collapsible Thinking Rail with RAG & Wikipedia steps, Morphing InputSwitch prompt box with mode switching (`Chat`, `Search`, `Write`, `Deep Search`, `Think`), and Web Speech API voice input.
- **ZIV Robot Assistant:** Animated mascot stage with voice recognition, Text-to-Speech (English & Tamil), and selectable agent personas.
- **Local Persistent Vector Database & Hybrid RAG:**
  - CPU-first, low-RAM persistent local index (`FAISS IndexFlatIP` when allowed, automatic `NumPy float32` flat fallback).
  - Multi-format document loader (`.pdf`, `.docx` with stdlib fallback, `.txt`, `.md`, `.csv`, `.json`, `.html`).
  - Hybrid **Vector DB Cosine + BM25 + TF-IDF** retrieval with Reciprocal Rank Fusion (RRF), reranking, and source citations.
  - Full `/api/vector/*` management API (`add`, `upload`, `search`, `update`, `delete`, `reindex`, `documents`, `stats`, `health`, `backup`, `restore`, `clear`) and a clean **Search Index** UI inside **Library**.
- **Lightweight NLP Layer (`backend-python/app/nlp/`):** English/Tamil preprocessing, Unicode NFC normalization, language & intent detection, NER, query rewriting, TF-IDF similarity, and extractive summarization.
- **Account & Settings:** Theme toggle (Light/Dark), 6 accent palettes, editable profile (Name + Email with validation), active device management, and chat history controls.

---

## Android APK Download (GitHub Releases)

[![Download Android APK](https://img.shields.io/badge/Download-Android%20APK%20(Debug)-2563EB?style=for-the-badge&logo=android&logoColor=white)](https://github.com/pandeeswaran-08/Ziv-Think-AI/releases/latest/download/ziv-think-debug.apk)

- **Latest Release:** https://github.com/pandeeswaran-08/Ziv-Think-AI/releases/latest
- **Direct APK Link (active once Actions build finishes green):** https://github.com/pandeeswaran-08/Ziv-Think-AI/releases/latest/download/ziv-think-debug.apk
- **CI Workflow Runs:** https://github.com/pandeeswaran-08/Ziv-Think-AI/actions

> **Note:** Debug APKs point to `http://10.0.2.2:8000` (Android Emulator loopback). For a physical phone, update `API_BASE_URL` in `android-kotlin/app/build.gradle.kts` to your backend LAN or HTTPS URL before rebuilding.

---

## Quick Start (Windows 11)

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

### 3. Run in Development (Two Terminals)
```powershell
# Terminal 1 — FastAPI backend (http://localhost:8000, Swagger: /docs)
npm run dev:backend

# Terminal 2 — React frontend (http://localhost:5173)
npm run dev:frontend
```

### 4. Android App (`android-kotlin/`)
Open `android-kotlin/` in **Android Studio** with **JDK 17 or 21** selected to sync Gradle and run on an Android device or emulator (`minSdk 26`, `targetSdk 35`).

---

## Verification Tests

```powershell
# Vector DB, loaders, Hybrid RAG & FastAPI endpoint tests
backend-python\.venv\Scripts\python.exe backend-python\test_vector_db.py

# Lightweight NLP module tests
backend-python\.venv\Scripts\python.exe backend-python\test_nlp.py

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
