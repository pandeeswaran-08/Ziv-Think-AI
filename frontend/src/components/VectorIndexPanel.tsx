import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Database,
  FileText,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
  AlertCircle,
} from 'lucide-react';
import {
  backupVectorDb,
  deleteVectorDocument,
  fetchVectorHealth,
  fetchVectorStats,
  reindexVectorDb,
  searchVectorDb,
  uploadVectorFile,
  type VectorHealthResponse,
  type VectorSearchHit,
  type VectorStatsResponse,
} from '../utils/api';

interface VectorIndexPanelProps {
  open: boolean;
  onClose: () => void;
  onToast: (message: string) => void;
  onDocumentsChanged?: () => void;
}

export function VectorIndexPanel({
  open,
  onClose,
  onToast,
  onDocumentsChanged,
}: VectorIndexPanelProps) {
  const [stats, setStats] = useState<VectorStatsResponse | null>(null);
  const [health, setHealth] = useState<VectorHealthResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [metric, setMetric] = useState<'cosine' | 'ip' | 'l2'>('cosine');
  const [topK, setTopK] = useState(5);
  const [searchResults, setSearchResults] = useState<VectorSearchHit[] | null>(null);
  const [searching, setSearching] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, h] = await Promise.all([fetchVectorStats(), fetchVectorHealth()]);
      setStats(s);
      setHealth(h);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Vector DB API.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void refresh();
    }
  }, [open, refresh]);

  if (!open) return null;

  const handleUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setBusyAction('upload');
    let indexed = 0;
    let duplicates = 0;
    try {
      for (const file of Array.from(fileList)) {
        const res = await uploadVectorFile(file);
        if (res.status === 'duplicate') {
          duplicates += 1;
        } else {
          indexed += 1;
        }
      }
      await refresh();
      onDocumentsChanged?.();
      if (duplicates > 0 && indexed === 0) {
        onToast(`${duplicates} duplicate document(s) skipped`);
      } else {
        onToast(`Indexed ${indexed} file(s)${duplicates ? `, ${duplicates} skipped` : ''}`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Document indexing failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q || searching) return;
    setSearching(true);
    try {
      const res = await searchVectorDb({ query: q, topK, metric });
      setSearchResults(res.results);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Search failed');
    } finally {
      setSearching(false);
    }
  };

  const handleDeleteDoc = async (docId: string, filename: string) => {
    setBusyAction(`del:${docId}`);
    try {
      await deleteVectorDocument(docId);
      await refresh();
      onDocumentsChanged?.();
      onToast(`Removed "${filename}" from search index`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to delete document');
    } finally {
      setBusyAction(null);
    }
  };

  const handleReindex = async () => {
    setBusyAction('reindex');
    try {
      const res = await reindexVectorDb();
      await refresh();
      onToast(`Re-indexed ${res.total_chunks} chunk(s)`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Re-index failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handleBackup = async () => {
    setBusyAction('backup');
    try {
      const res = await backupVectorDb('manual');
      await refresh();
      onToast(`Backup saved: ${res.backupName}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Backup failed');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vector-panel-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/45 dark:bg-slate-950/65 p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-2xl max-h-[90vh] bg-app-surface rounded-t-3xl sm:rounded-2xl border border-app-border flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-app-border flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-primary-container text-on-primary-container inline-flex items-center justify-center shrink-0">
              <Database className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 id="vector-panel-title" className="text-[16px] font-semibold text-app-text truncate">
                Knowledge Search Index
              </h2>
              <p className="text-[12px] text-app-muted truncate">
                Local persistent vector index &amp; semantic retrieval
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              aria-label="Refresh index status"
              onClick={() => void refresh()}
              disabled={loading}
              className="w-9 h-9 rounded-full inline-flex items-center justify-center text-app-muted hover:bg-app-secondary transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              aria-label="Close search index panel"
              onClick={onClose}
              className="w-9 h-9 rounded-full inline-flex items-center justify-center text-app-muted hover:bg-app-secondary transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-5">
          {error && (
            <div className="rounded-xl bg-error-container/30 border border-error/30 px-3.5 py-3 flex items-start gap-2.5 text-[13px] text-error">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Backend unavailable</p>
                <p className="text-[12px] opacity-90">{error}</p>
              </div>
            </div>
          )}

          {/* Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl bg-app-secondary/70 border border-app-border px-3 py-2.5">
              <p className="text-[11px] text-app-muted">Documents</p>
              <p className="text-[20px] font-bold text-app-text tabular-nums">
                {stats?.totalDocuments ?? '—'}
              </p>
            </div>
            <div className="rounded-xl bg-app-secondary/70 border border-app-border px-3 py-2.5">
              <p className="text-[11px] text-app-muted">Chunks</p>
              <p className="text-[20px] font-bold text-app-text tabular-nums">
                {stats?.totalChunks ?? '—'}
              </p>
            </div>
            <div className="rounded-xl bg-app-secondary/70 border border-app-border px-3 py-2.5">
              <p className="text-[11px] text-app-muted">Health</p>
              <p className="text-[13px] font-semibold mt-1 inline-flex items-center gap-1 text-app-text">
                {health?.ok ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Healthy</span>
                  </>
                ) : (
                  <span className="text-app-muted">Checking…</span>
                )}
              </p>
            </div>
            <div className="rounded-xl bg-app-secondary/70 border border-app-border px-3 py-2.5">
              <p className="text-[11px] text-app-muted">Process RAM</p>
              <p className="text-[14px] font-semibold text-app-text tabular-nums mt-1">
                {stats?.memoryMb != null ? `${stats.memoryMb} MB` : '—'}
              </p>
            </div>
          </div>

          {/* Model & Backend Info */}
          {stats && (
            <div className="rounded-xl border border-app-border bg-app-bg/60 px-3.5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-app-muted">
              <span>
                Index: <strong className="text-app-text">{stats.backend}</strong>
              </span>
              <span>
                Embedding: <strong className="text-app-text">{stats.embedding.backend}</strong> ({stats.embedding.dimension}d, {stats.embedding.device.toUpperCase()})
              </span>
              <span>
                Persisted: <strong className="text-app-text">{stats.persisted ? 'Yes' : 'Empty'}</strong>
              </span>
              <span>
                Backups: <strong className="text-app-text">{stats.backups.length}</strong>
              </span>
            </div>
          )}

          {/* Action Bar */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.txt,.md,.csv,.json,.html,.htm,.log"
              onChange={(e) => {
                void handleUpload(e.target.files);
                e.target.value = '';
              }}
              hidden
            />
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => fileInputRef.current?.click()}
              className="h-9 px-3.5 rounded-full bg-primary text-on-primary text-[12px] font-semibold inline-flex items-center gap-1.5 hover:bg-primary-dark disabled:opacity-60 transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{busyAction === 'upload' ? 'Indexing…' : 'Index File'}</span>
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleReindex()}
              className="h-9 px-3.5 rounded-full bg-app-secondary text-app-text text-[12px] font-semibold inline-flex items-center gap-1.5 hover:bg-app-border/70 disabled:opacity-60 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'reindex' ? 'animate-spin' : ''}`} />
              <span>Re-index</span>
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleBackup()}
              className="h-9 px-3.5 rounded-full bg-app-secondary text-app-text text-[12px] font-semibold inline-flex items-center gap-1.5 hover:bg-app-border/70 disabled:opacity-60 transition-colors"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>{busyAction === 'backup' ? 'Saving…' : 'Backup'}</span>
            </button>
          </div>

          {/* Semantic Search Test Interface */}
          <form onSubmit={handleSearch} className="rounded-2xl border border-app-border bg-app-bg/40 p-3.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-semibold text-app-text">Test Semantic Search</p>
              <div className="flex items-center gap-1.5 text-[11px]">
                <select
                  aria-label="Similarity metric"
                  value={metric}
                  onChange={(e) => setMetric(e.target.value as 'cosine' | 'ip' | 'l2')}
                  className="h-7 rounded-lg bg-app-surface border border-app-border px-2 text-app-text focus:outline-none focus:border-primary"
                >
                  <option value="cosine">Cosine</option>
                  <option value="ip">Inner Product</option>
                  <option value="l2">L2 Distance</option>
                </select>
                <select
                  aria-label="Top K results"
                  value={topK}
                  onChange={(e) => setTopK(Number(e.target.value))}
                  className="h-7 rounded-lg bg-app-surface border border-app-border px-2 text-app-text focus:outline-none focus:border-primary"
                >
                  {[3, 5, 8, 10].map((k) => (
                    <option key={k} value={k}>
                      Top {k}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-app-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Query in English or Tamil…"
                  className="w-full h-9 pl-9 pr-3 rounded-full bg-app-surface border border-app-border text-[13px] text-app-text placeholder:text-app-muted focus:outline-none focus:border-primary"
                />
              </div>
              <button
                type="submit"
                disabled={searching || !query.trim()}
                className="h-9 px-4 rounded-full bg-app-text text-app-bg text-[12px] font-semibold hover:opacity-90 disabled:opacity-50 shrink-0"
              >
                {searching ? 'Searching…' : 'Search'}
              </button>
            </div>

            {searchResults !== null && (
              <div className="flex flex-col gap-2 pt-1 max-h-52 overflow-y-auto">
                {searchResults.length === 0 ? (
                  <p className="text-[12px] text-app-muted py-2 text-center">
                    No matching chunks found in the index.
                  </p>
                ) : (
                  searchResults.map((hit) => (
                    <div
                      key={hit.chunk_id}
                      className="rounded-xl bg-app-surface border border-app-border px-3 py-2 text-[12px] flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-app-text truncate">
                          {hit.filename} · p.{hit.page_number}
                        </span>
                        <span className="text-[11px] font-mono text-primary shrink-0">
                          {hit.metric === 'l2' ? `dist ${hit.score}` : `score ${hit.score}`}
                        </span>
                      </div>
                      <p className="text-app-muted line-clamp-2">{hit.content}</p>
                    </div>
                  ))
                )}
              </div>
            )}
          </form>

          {/* Indexed Documents List */}
          <div className="flex flex-col gap-2">
            <p className="text-[13px] font-semibold text-app-text">
              Indexed Documents ({stats?.documents.length ?? 0})
            </p>
            {!stats || stats.documents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-app-border px-4 py-6 text-center text-[12.5px] text-app-muted">
                No documents are currently indexed. Upload a PDF, DOCX, TXT, MD, or CSV file above.
              </div>
            ) : (
              <div className="rounded-2xl border border-app-border divide-y divide-app-border overflow-hidden">
                {stats.documents.map((doc) => (
                  <div
                    key={doc.document_id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-app-surface"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-primary shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-app-text truncate">
                          {doc.filename}
                        </p>
                        <p className="text-[11px] text-app-muted tabular-nums truncate">
                          {doc.chunk_count} chunk{doc.chunk_count === 1 ? '' : 's'} · {doc.source_type} · id {doc.document_id}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${doc.filename} from index`}
                      disabled={busyAction === `del:${doc.document_id}`}
                      onClick={() => void handleDeleteDoc(doc.document_id, doc.filename)}
                      className="w-8 h-8 rounded-full inline-flex items-center justify-center text-app-muted hover:text-error hover:bg-error-container/30 transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
