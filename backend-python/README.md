# Ziv Think — Python FastAPI Backend

100% Python backend built with **FastAPI + LangChain + LangGraph + NLP + Local Vector DB (`FAISS` / persistent `NumPy` float32) + Web Scraping (`httpx` + `BeautifulSoup4`)**, powering both the React web frontend and the Kotlin Android app.

## Structure
```
backend-python/
├── app/
│   ├── __init__.py
│   ├── config.py              # Typed environment config (.env)
│   ├── schemas.py             # Pydantic models (camelCase & snake_case)
│   ├── prompts.py             # Bilingual system prompts, models, explore feed
│   ├── scraper.py             # SSRF-safe async web scraper (httpx + BS4) & Wikipedia API
│   ├── graph.py               # LangGraph StateGraph Agentic RAG pipeline
│   ├── llm.py                 # LangChain ChatGoogleGenerativeAI / ChatGroq streaming
│   ├── main.py                # FastAPI app, CORS, auth middleware, REST & SSE routes
│   ├── api/
│   │   ├── auth.py            # Shared optional API-key auth helper
│   │   ├── nlp_routes.py      # /api/nlp/* routes
│   │   └── vector_routes.py   # /api/vector/* routes
│   ├── nlp/                   # EN + TA preprocessing, query understanding, rewriter, NER, etc.
│   ├── rag/
│   │   ├── __init__.py        # RagStore facade & backwards-compatible exports
│   │   ├── document_loader.py # PDF, DOCX (with stdlib fallback), TXT, MD, CSV, JSON, HTML
│   │   ├── chunking.py        # NLP-cleaned page-aware LangChain text splitter
│   │   ├── retriever.py       # Vector DB semantic retriever
│   │   ├── hybrid_retriever.py# Vector + BM25 + TF-IDF cosine via Reciprocal Rank Fusion (RRF)
│   │   ├── reranker.py        # Lightweight CPU reranker + deduplication
│   │   └── rag_chain.py       # Grounded context builder with citations
│   └── vector_db/
│       ├── vector_store.py    # Unified LocalVectorStore facade
│       ├── embedding_manager.py # Lazy-loaded CPU embeddings + LRU query cache (E5 prefix aware)
│       ├── index_manager.py   # FAISS IndexFlatIP (auto) / NumPy float32 flat fallback
│       ├── document_manager.py# Add, page-aware add, update, delete, reindex, dedupe
│       ├── similarity_search.py # Cosine, Inner Product, L2, threshold, metadata filter
│       ├── metadata_manager.py# Per-chunk metadata & SHA-256 duplicate hashes
│       └── persistence.py     # Atomic save/load, path-safe backup & restore
├── data/vector_index/         # Persisted local vector index & backups
├── main.py                    # Entrypoint (`uvicorn main:app`)
├── requirements.txt
├── test_nlp.py
├── test_vector_db.py          # Full Vector DB, loader, hybrid RAG & API test suite
├── test_workflow.py
└── .env.example
```

## RAG Pipeline
`USER QUERY -> NLP Preprocessing -> Query Understanding/Rewriting -> Query Embedding -> Local Vector DB + BM25 + TF-IDF -> RRF Fusion -> Reranker -> Context Builder with Citations -> LangChain/LangGraph -> Streaming Response`

## Windows 11 Setup (CPU-First, 8GB RAM Optimized)
```powershell
cd backend-python
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
# Add GEMINI_API_KEY and/or GROQ_API_KEY (no paid embedding API required)
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

### Optional Upgrades (Only if Needed)
```powershell
# PDF text extraction (DOCX works out of the box via Python stdlib ZIP/XML fallback)
pip install pypdf

# Native FAISS (if Windows Application Control policy allows native C++ DLLs)
pip install faiss-cpu

# Neural sentence-transformer embeddings (CPU; higher RAM usage)
pip install sentence-transformers
# Then set in .env:
# VECTOR_USE_TRANSFORMER=true
# VECTOR_EMBEDDING_MODEL=sentence-transformers/all-MiniLM-L6-v2
#   or for Tamil + multilingual:
# VECTOR_EMBEDDING_MODEL=intfloat/multilingual-e5-small
```

> **Note:** If `faiss-cpu` or `sentence-transformers` are not installed (or blocked by Windows policy), Ziv Think automatically runs with zero errors using a persistent **NumPy float32 flat index** (`vectors.npy` + `metadata.json`) and a lightweight **EN + TA `local-hash-384`** CPU embedder (~55 MB RSS total).

## Verification Tests
```powershell
.venv\Scripts\python.exe test_vector_db.py
.venv\Scripts\python.exe test_nlp.py
```

Interactive Swagger docs: `http://localhost:8000/docs`

## API Endpoints

### Core & RAG
- `GET /api/health` — health check + active stack info
- `GET /api/providers` — configured provider flags (never exposes keys)
- `GET /api/models` — available model options
- `GET /api/explore?category=&lang=&q=` — bilingual Explore feed
- `POST /api/chat/stream` — SSE streaming chat via LangChain + LangGraph RAG
- `POST /api/scrape` — SSRF-safe web scraping & auto-indexing
- `GET /api/rag/wikipedia?q=&lang=&limit=` — live English/Tamil Wikipedia search
- `GET /api/rag/documents` — list indexed RAG documents
- `POST /api/rag/ingest` — ingest custom document text
- `DELETE /api/rag/documents/{doc_id}` — remove indexed document
- `POST /api/rag/query` — execute the LangGraph Agentic RAG pipeline directly

### Vector Database (`/api/vector`)
- `POST /api/vector/add` — add text document with metadata & duplicate check
- `POST /api/vector/upload` — multipart upload (`.pdf`, `.docx`, `.txt`, `.md`, `.csv`, `.json`, `.html`)
- `POST /api/vector/search` — semantic search (`cosine`, `ip`, `l2`, `topK`, `minScore`, metadata filter)
- `POST /api/vector/update` — replace document chunks cleanly (no duplicates)
- `DELETE /api/vector/delete/{document_id}` — remove document from vector index & RAG cache
- `POST /api/vector/reindex` — re-embed all stored chunks and rebuild index
- `GET /api/vector/documents` — list indexed vector documents
- `GET /api/vector/stats` — counts, backend, embedding model, persistence, RAM MB, backups
- `GET /api/vector/health` — health check, FAISS availability, RAM MB, device
- `POST /api/vector/backup` — create timestamped backup snapshot
- `POST /api/vector/restore` — restore from a saved backup snapshot
- `POST /api/vector/clear` — clear index files
