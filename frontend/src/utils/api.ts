import type { AppSettings, AttachmentItem } from '../types';

const DEFAULT_PROD_API_BASE = 'https://ziv-think-ai.onrender.com';
const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.PROD ? DEFAULT_PROD_API_BASE : '')
).replace(/\/+$/, '');

function apiUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}

export interface RagStepPayload {
  kind: 'file' | 'search';
  label: string;
  detail?: string;
  duration?: string;
  targetFileName?: string;
}

export interface StreamChatOptions {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  tool?: string | null;
  agent?: string | null;
  settings: AppSettings;
  attachment?: AttachmentItem | null;
  voiceMode?: boolean;
  signal?: AbortSignal;
  onText: (delta: string) => void;
  onThought?: (delta: string) => void;
  onRagSteps?: (steps: RagStepPayload[]) => void;
  onDone?: (meta: { durationSec: number; thoughtSummary: string | null }) => void;
  onError: (message: string) => void;
}

export async function streamChatCompletion(opts: StreamChatOptions): Promise<void> {
  const {
    message,
    history,
    tool,
    agent,
    settings,
    attachment,
    voiceMode,
    signal,
    onText,
    onThought,
    onRagSteps,
    onDone,
    onError,
  } = opts;

  let response: Response;
  try {
    response = await fetch(apiUrl('/api/chat/stream'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        message,
        history,
        tool: tool || null,
        agent: agent || null,
        personality: settings.personality,
        responseLength: settings.responseLength,
        language: settings.preferredLanguage,
        customAbout: settings.customAbout,
        customStyle: settings.customStyle,
        voiceMode: Boolean(voiceMode),
        documentRag: settings.documentRag,
        attachment: attachment
          ? {
              name: attachment.name,
              mimeType: attachment.mimeType,
              data: attachment.data,
              textContent: attachment.textContent,
            }
          : null,
      }),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return;
    }
    onError('Unable to reach the Ziv Think server. Please try again.');
    return;
  }

  if (!response.ok) {
    let errorMsg = `Server error (${response.status}).`;
    try {
      const data = await response.json();
      if (data?.error) errorMsg = data.error;
    } catch {
      // ignore parse failure
    }
    onError(errorMsg);
    return;
  }

  if (!response.body) {
    onError('Streaming response was empty.');
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const chunks = buffer.split('\n\n');
      buffer = chunks.pop() || '';

      for (const chunk of chunks) {
        const lines = chunk.split('\n');
        let eventType = 'message';
        let dataRaw = '';
        for (const line of lines) {
          if (line.startsWith('event:')) {
            eventType = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataRaw += line.slice(5).trim();
          }
        }
        if (!dataRaw) continue;
        try {
          const parsed = JSON.parse(dataRaw);
          if (eventType === 'text' && parsed.delta) {
            onText(String(parsed.delta));
          } else if (eventType === 'thought' && parsed.delta) {
            onThought?.(String(parsed.delta));
          } else if (eventType === 'rag' && Array.isArray(parsed.steps)) {
            onRagSteps?.(parsed.steps as RagStepPayload[]);
          } else if (eventType === 'done') {
            onDone?.({
              durationSec: Number(parsed.durationSec) || 1.2,
              thoughtSummary: parsed.thoughtSummary || null,
            });
          } else if (eventType === 'error') {
            onError(parsed.error || 'Assistant returned an error.');
          }
        } catch {
          // ignore malformed SSE chunk
        }
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return;
    }
    onError('Stream interrupted. Please try again.');
  }
}

export function formatFileSize(bytes: number): string {
  const kb = Math.max(1, Math.round(bytes / 1024));
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
}

export async function scrapeUrlToLibrary(url: string): Promise<{
  url: string;
  title: string;
  text: string;
  indexedDoc: { id: string; chunkCount: number };
}> {
  const res = await fetch(apiUrl('/api/scrape'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Failed to scrape URL (${res.status}).`);
  }
  return data;
}

export async function ingestRagDocument(input: {
  id?: string;
  title: string;
  text: string;
  sourceType?: 'upload' | 'web' | 'wikipedia';
}): Promise<void> {
  await fetch(apiUrl('/api/rag/ingest'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: input.id,
      title: input.title,
      text: input.text,
      sourceType: input.sourceType || 'upload',
    }),
  }).catch(() => {
    // Non-blocking background indexing
  });
}

export function speakTextWithBrowser(
  text: string,
  options: { speed?: number; lang?: string; onStart?: () => void; onEnd?: () => void }
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options.onEnd?.();
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    const cleaned = text.replace(/[*_`#>-]+/g, ' ').replace(/\s+/g, ' ').trim();
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.rate = options.speed ?? 1.0;
    const hasTamil = /[\u0B80-\u0BFF]/.test(cleaned);
    utterance.lang = options.lang || (hasTamil ? 'ta-IN' : 'en-IN');
    utterance.onstart = () => options.onStart?.();
    utterance.onend = () => options.onEnd?.();
    utterance.onerror = () => options.onEnd?.();
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    options.onEnd?.();
    return false;
  }
}

export function stopBrowserSpeech(): void {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// Vector Database Management API
// ---------------------------------------------------------------------------

export interface VectorDocumentSummary {
  document_id: string;
  filename: string;
  source_type: string;
  source_url?: string | null;
  chunk_count: number;
  preview: string;
  created_at?: string | null;
}

export interface VectorEmbeddingInfo {
  backend: string;
  configuredModel?: string;
  dimension: number;
  device: string;
  normalized: boolean;
  multilingualSupport: boolean;
  e5PrefixEnabled?: boolean;
  cacheEntries?: number;
  paidApiRequired: boolean;
  fallbackReason?: string | null;
}

export interface VectorStatsResponse {
  backend: string;
  totalDocuments: number;
  totalChunks: number;
  embedding: VectorEmbeddingInfo;
  indexDir: string;
  persisted: boolean;
  memoryMb?: number;
  backups: string[];
  documents: VectorDocumentSummary[];
}

export interface VectorHealthResponse {
  ok: boolean;
  backend: string;
  totalChunks: number;
  totalDocuments: number;
  faissAvailable: boolean;
  embeddingModel: string;
  memoryMb?: number;
  device: string;
}

export interface VectorSearchHit {
  document_id: string;
  chunk_id: string;
  filename: string;
  content: string;
  page_number: number;
  source_type: string;
  source_url?: string | null;
  score: number;
  metric: 'cosine' | 'ip' | 'l2';
  metadata?: Record<string, unknown>;
  created_at?: string;
}

async function parseErrorDetail(res: Response, fallback: string): Promise<string> {
  const data = await res.json().catch(() => ({}));
  return (data?.detail || data?.error || fallback) as string;
}

export async function fetchVectorStats(): Promise<VectorStatsResponse> {
  const res = await fetch(apiUrl('/api/vector/stats'));
  if (!res.ok) throw new Error(await parseErrorDetail(res, `Failed to load index stats (${res.status}).`));
  return res.json();
}

export async function fetchVectorHealth(): Promise<VectorHealthResponse> {
  const res = await fetch(apiUrl('/api/vector/health'));
  if (!res.ok) throw new Error(await parseErrorDetail(res, `Vector DB health check failed (${res.status}).`));
  return res.json();
}

export async function uploadVectorFile(
  file: File,
  options?: { documentId?: string; allowDuplicate?: boolean }
): Promise<{
  status: string;
  document_id: string;
  filename: string;
  chunk_count: number;
  page_count: number;
  preview: string;
}> {
  const form = new FormData();
  form.append('file', file);
  if (options?.documentId) form.append('document_id', options.documentId);
  form.append('allow_duplicate', String(Boolean(options?.allowDuplicate)));

  const res = await fetch(apiUrl('/api/vector/upload'), {
    method: 'POST',
    body: form,
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res, `Upload failed (${res.status}).`));
  return res.json();
}

export async function searchVectorDb(params: {
  query: string;
  topK?: number;
  metric?: 'cosine' | 'ip' | 'l2';
  minScore?: number | null;
  sourceType?: string | null;
}): Promise<{ query: string; metric: string; count: number; backend: string; results: VectorSearchHit[] }> {
  const res = await fetch(apiUrl('/api/vector/search'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: params.query,
      topK: params.topK ?? 5,
      metric: params.metric ?? 'cosine',
      minScore: params.minScore ?? null,
      sourceType: params.sourceType || null,
      dedupe: true,
    }),
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res, `Search failed (${res.status}).`));
  return res.json();
}

export async function deleteVectorDocument(documentId: string): Promise<{ removed: boolean }> {
  const res = await fetch(apiUrl(`/api/vector/delete/${encodeURIComponent(documentId)}`), {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res, `Delete failed (${res.status}).`));
  return res.json();
}

export async function reindexVectorDb(): Promise<{ status: string; total_chunks: number }> {
  const res = await fetch(apiUrl('/api/vector/reindex'), { method: 'POST' });
  if (!res.ok) throw new Error(await parseErrorDetail(res, `Re-index failed (${res.status}).`));
  return res.json();
}

export async function backupVectorDb(label?: string): Promise<{ backupName: string; files: string[] }> {
  const res = await fetch(apiUrl('/api/vector/backup'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ label: label || null }),
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res, `Backup failed (${res.status}).`));
  return res.json();
}
