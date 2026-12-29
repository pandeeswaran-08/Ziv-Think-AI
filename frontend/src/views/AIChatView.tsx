import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Brain,
  Check,
  ChevronDown,
  Copy,
  FileText,
  Globe,
  Menu,
  MoreVertical,
  RefreshCw,
  Share,
  SquarePen,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { MarkdownText } from '../components/MarkdownText';
import { PromptComposer } from '../components/PromptComposer';
import { useApp } from '../context/AppContext';
import { FEEDBACK_REASONS } from '../data/seedData';
import type { AttachmentItem, ChatMessage, ThinkingStep } from '../types';
import { speakTextWithBrowser, stopBrowserSpeech, streamChatCompletion } from '../utils/api';

function ThinkingRailTree({
  steps,
  durationSec,
  isStreaming,
  onOpenFile,
}: {
  steps: ThinkingStep[];
  durationSec?: number;
  isStreaming?: boolean;
  onOpenFile: (name: string) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const [openNoteIds, setOpenNoteIds] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    steps.forEach((s) => {
      if (s.kind === 'thought') map[s.id] = true;
    });
    return map;
  });

  const fileCount = steps.filter((s) => s.kind === 'file').length;
  const searchCount = steps.filter((s) => s.kind === 'search').length;

  const summaryParts: string[] = [];
  if (isStreaming) {
    summaryParts.push('Thinking...');
  } else {
    summaryParts.push(`Thought for ${durationSec ?? 1}s`);
    if (fileCount > 0) summaryParts.push(`read ${fileCount} ${fileCount === 1 ? 'file' : 'files'}`);
    if (searchCount > 0) summaryParts.push(`searched ${searchCount} ${searchCount === 1 ? 'time' : 'times'}`);
  }

  return (
    <section aria-label="AI thinking process" className="flex flex-col">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="inline-flex items-center gap-1.5 py-1 text-left text-[12px] font-medium text-app-muted hover:text-app-text transition-colors w-fit"
      >
        <Brain className="w-4 h-4 text-primary shrink-0" />
        <span>{summaryParts.join(' · ')}</span>
        <ChevronDown
          className={`w-4 h-4 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
        />
      </button>

      {expanded && (
        <div className="flex flex-col pt-1">
          {steps.map((step, index) => {
            const isLast = index === steps.length - 1;
            const noteOpen = Boolean(openNoteIds[step.id]);

            return (
              <div key={step.id} className="relative flex flex-col">
                <div className="relative flex items-center min-h-8 pl-12 pr-2">
                  {/* SVG curved rail branch */}
                  <svg
                    className="absolute left-0 top-0 bottom-0 w-12 h-full text-app-border pointer-events-none"
                    viewBox="0 0 48 32"
                    preserveAspectRatio="none"
                    fill="none"
                    aria-hidden="true"
                  >
                    {!isLast || (step.kind === 'thought' && step.detail && noteOpen) ? (
                      <line x1="12.5" y1="0" x2="12.5" y2="32" stroke="currentColor" strokeWidth="1.25" />
                    ) : null}
                    <path
                      d={
                        isLast && !(step.kind === 'thought' && step.detail && noteOpen)
                          ? 'M12.5 0 L12.5 10 Q12.5 16 18.5 16 L28 16'
                          : 'M12.5 10 Q12.5 16 18.5 16 L28 16'
                      }
                      stroke="currentColor"
                      strokeWidth="1.25"
                      fill="none"
                    />
                  </svg>

                  <span className="absolute left-7 top-1/2 -translate-y-1/2 text-app-muted">
                    {step.kind === 'thought' && <Brain className="w-3.5 h-3.5" />}
                    {step.kind === 'file' && <FileText className="w-3.5 h-3.5" />}
                    {step.kind === 'search' && <Globe className="w-3.5 h-3.5" />}
                  </span>

                  {step.kind === 'thought' ? (
                    <button
                      type="button"
                      aria-expanded={noteOpen}
                      onClick={() =>
                        setOpenNoteIds((prev) => ({ ...prev, [step.id]: !prev[step.id] }))
                      }
                      className="flex items-center gap-2 text-left text-[12px] font-medium text-app-text hover:text-primary transition-colors"
                    >
                      <span>{step.label}</span>
                      {step.duration && (
                        <span className="font-mono text-[11px] text-app-muted tabular-nums">
                          {step.duration}
                        </span>
                      )}
                      {step.detail && (
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-app-muted transition-transform duration-150 ${
                            noteOpen ? 'rotate-180' : ''
                          }`}
                        />
                      )}
                    </button>
                  ) : step.kind === 'file' ? (
                    <div className="flex items-center gap-1.5 flex-wrap text-[12px]">
                      <span className="text-app-muted">{step.label}</span>
                      <button
                        type="button"
                        onClick={() => onOpenFile(step.targetFileName || '')}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 bg-app-secondary border border-app-border font-mono text-[11px] text-app-text hover:border-primary transition-colors"
                      >
                        {step.targetFileName}
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 flex-wrap text-[12px]">
                      <span className="text-app-muted">{step.label}</span>
                      <span className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 bg-app-secondary border border-app-border text-[11px] text-app-text">
                        {step.detail}
                      </span>
                      {step.duration && (
                        <span className="text-[11px] text-app-muted">{step.duration}</span>
                      )}
                    </div>
                  )}
                </div>

                {step.kind === 'thought' && step.detail && noteOpen && (
                  <div className="relative pl-12 pr-2 pb-1.5">
                    {!isLast && (
                      <svg
                        className="absolute left-0 top-0 bottom-0 w-12 h-full text-app-border pointer-events-none"
                        viewBox="0 0 48 40"
                        preserveAspectRatio="none"
                        fill="none"
                        aria-hidden="true"
                      >
                        <line x1="12.5" y1="0" x2="12.5" y2="40" stroke="currentColor" strokeWidth="1.25" />
                      </svg>
                    )}
                    <p className="text-[12px] text-app-muted leading-relaxed">
                      {step.detail}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function AIChatView() {
  const {
    sidebarOpen,
    setSidebarOpen,
    threads,
    activeThreadId,
    setThreads,
    createNewThread,
    settings,
    setActiveView,
    showToast,
    consumePendingLaunch,
  } = useApp();

  const activeThread = threads.find((t) => t.id === activeThreadId) || threads[0];
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  // Feedback sheet
  const [feedbackMsgId, setFeedbackMsgId] = useState<string | null>(null);
  const [selectedReasons, setSelectedReasons] = useState<string[]>([]);
  const [feedbackNote, setFeedbackNote] = useState('');

  const abortRef = useRef<AbortController | null>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeThread?.messages.length, isStreaming]);

  const sendMessage = useCallback(
    async (payload: {
      text: string;
      tool: string | null;
      attachment: AttachmentItem | null;
    }) => {
      const targetThreadId = activeThreadId;
      const existingMessages =
        threads.find((t) => t.id === targetThreadId)?.messages || [];

      const userText = payload.text || (payload.attachment ? `Summarize ${payload.attachment.name}` : '');
      if (!userText && !payload.attachment) return;

      const userMsgId = `u-${Date.now()}`;
      const aiMsgId = `a-${Date.now() + 1}`;
      const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      const userMsg: ChatMessage = {
        id: userMsgId,
        role: 'user',
        content: userText,
        tool: payload.tool,
        attachment: payload.attachment
          ? {
              name: payload.attachment.name,
              isImage: payload.attachment.isImage,
              previewUrl: payload.attachment.previewUrl,
            }
          : null,
        timestamp: nowTime,
      };

      const initialSteps: ThinkingStep[] = [
        {
          id: `${aiMsgId}-thought`,
          kind: 'thought',
          label: 'Thought process',
          detail: 'Analyzing prompt and assembling bilingual response...',
        },
      ];
      if (payload.attachment) {
        initialSteps.push({
          id: `${aiMsgId}-file`,
          kind: 'file',
          label: 'Read',
          targetFileName: payload.attachment.name,
        });
      }
      if (payload.tool === 'Search' || payload.tool === 'Deep Search') {
        initialSteps.push({
          id: `${aiMsgId}-search`,
          kind: 'search',
          label: 'Mode',
          detail: payload.tool,
        });
      }

      const aiPlaceholder: ChatMessage = {
        id: aiMsgId,
        role: 'assistant',
        content: '',
        thinkingSteps: initialSteps,
        isStreaming: true,
        timestamp: nowTime,
      };

      setThreads((prev) =>
        prev.map((t) => {
          if (t.id !== targetThreadId) return t;
          const nextTitle =
            t.messages.length === 0
              ? userText.length > 36
                ? `${userText.slice(0, 36)}…`
                : userText
              : t.title;
          return {
            ...t,
            title: nextTitle,
            updatedAt: 'Just now',
            messages: [...t.messages, userMsg, aiPlaceholder],
          };
        })
      );

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);

      const historyPayload = existingMessages
        .filter((m) => !m.isError && m.content.trim())
        .map((m) => ({ role: m.role, content: m.content }));

      let fullReply = '';
      let thoughtText = '';

      await streamChatCompletion({
        message: userText,
        history: historyPayload,
        tool: payload.tool,
        settings,
        attachment: payload.attachment,
        signal: controller.signal,
        onThought: (delta) => {
          thoughtText += delta;
          setThreads((prev) =>
            prev.map((t) =>
              t.id !== targetThreadId
                ? t
                : {
                    ...t,
                    messages: t.messages.map((m) =>
                      m.id !== aiMsgId
                        ? m
                        : {
                            ...m,
                            thinkingSteps: (m.thinkingSteps || []).map((s) =>
                              s.id === `${aiMsgId}-thought`
                                ? { ...s, detail: thoughtText }
                                : s
                            ),
                          }
                    ),
                  }
            )
          );
        },
        onRagSteps: (ragSteps) => {
          setThreads((prev) =>
            prev.map((t) =>
              t.id !== targetThreadId
                ? t
                : {
                    ...t,
                    messages: t.messages.map((m) =>
                      m.id !== aiMsgId
                        ? m
                        : {
                            ...m,
                            thinkingSteps: [
                              ...(m.thinkingSteps || []),
                              ...ragSteps.map((step, i) => ({
                                id: `${aiMsgId}-rag-${i}`,
                                kind: step.kind,
                                label: step.label,
                                detail: step.detail,
                                duration: step.duration,
                                targetFileName: step.targetFileName,
                              })),
                            ],
                          }
                    ),
                  }
            )
          );
        },
        onText: (delta) => {
          fullReply += delta;
          setThreads((prev) =>
            prev.map((t) =>
              t.id !== targetThreadId
                ? t
                : {
                    ...t,
                    messages: t.messages.map((m) =>
                      m.id === aiMsgId ? { ...m, content: fullReply } : m
                    ),
                  }
            )
          );
        },
        onDone: (meta) => {
          setIsStreaming(false);
          setThreads((prev) =>
            prev.map((t) =>
              t.id !== targetThreadId
                ? t
                : {
                    ...t,
                    messages: t.messages.map((m) =>
                      m.id !== aiMsgId
                        ? m
                        : {
                            ...m,
                            isStreaming: false,
                            thinkingDurationSec: meta.durationSec,
                            thinkingSteps: (m.thinkingSteps || []).map((s) =>
                              s.id === `${aiMsgId}-thought`
                                ? {
                                    ...s,
                                    duration: `${meta.durationSec}s`,
                                    detail:
                                      meta.thoughtSummary ||
                                      thoughtText ||
                                      'Completed reasoning and structured the answer clearly for readability.',
                                  }
                                : s
                            ),
                          }
                    ),
                  }
            )
          );
          if (settings.readRepliesAloud && fullReply) {
            speakTextWithBrowser(fullReply, {
              speed: settings.speechSpeed,
              onStart: () => setSpeakingId(aiMsgId),
              onEnd: () => setSpeakingId(null),
            });
          }
        },
        onError: (errMsg) => {
          setIsStreaming(false);
          setThreads((prev) =>
            prev.map((t) =>
              t.id !== targetThreadId
                ? t
                : {
                    ...t,
                    messages: t.messages.map((m) =>
                      m.id === aiMsgId
                        ? {
                            ...m,
                            isStreaming: false,
                            isError: true,
                            content: errMsg,
                            thinkingSteps: undefined,
                          }
                        : m
                    ),
                  }
            )
          );
        },
      });
    },
    [activeThreadId, threads, settings, setThreads]
  );

  // Consume any prompt launched from Home, Explore, or Document Library
  useEffect(() => {
    const launch = consumePendingLaunch();
    if (launch) {
      void sendMessage({
        text: launch.message,
        tool: launch.tool || null,
        attachment: launch.attachment || null,
      });
    }
  }, [consumePendingLaunch, sendMessage]);

  const handleStop = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setThreads((prev) =>
      prev.map((t) =>
        t.id !== activeThreadId
          ? t
          : {
              ...t,
              messages: t.messages.map((m) =>
                m.isStreaming ? { ...m, isStreaming: false } : m
              ),
            }
      )
    );
  };

  const handleCopy = (msg: ChatMessage) => {
    navigator.clipboard?.writeText(msg.content).catch(() => {});
    setCopiedId(msg.id);
    window.setTimeout(() => setCopiedId(null), 1400);
  };

  const handleSpeak = (msg: ChatMessage) => {
    if (speakingId === msg.id) {
      stopBrowserSpeech();
      setSpeakingId(null);
      return;
    }
    const ok = speakTextWithBrowser(msg.content, {
      speed: settings.speechSpeed,
      onStart: () => setSpeakingId(msg.id),
      onEnd: () => setSpeakingId(null),
    });
    if (!ok) {
      showToast('Speech playback is not available in this browser');
    }
  };

  const handleFeedback = (msgId: string, dir: 'up' | 'down') => {
    const current = activeThread?.messages.find((m) => m.id === msgId)?.feedback;
    if (dir === 'up') {
      const next = current === 'up' ? null : 'up';
      setThreads((prev) =>
        prev.map((t) =>
          t.id !== activeThreadId
            ? t
            : {
                ...t,
                messages: t.messages.map((m) =>
                  m.id === msgId ? { ...m, feedback: next } : m
                ),
              }
        )
      );
      if (next === 'up') showToast('Thanks for your feedback');
    } else {
      if (current === 'down') {
        setThreads((prev) =>
          prev.map((t) =>
            t.id !== activeThreadId
              ? t
              : {
                  ...t,
                  messages: t.messages.map((m) =>
                    m.id === msgId ? { ...m, feedback: null } : m
                  ),
                }
          )
        );
      } else {
        setSelectedReasons([]);
        setFeedbackNote('');
        setFeedbackMsgId(msgId);
      }
    }
  };

  const submitFeedback = () => {
    if (!feedbackMsgId) return;
    setThreads((prev) =>
      prev.map((t) =>
        t.id !== activeThreadId
          ? t
          : {
              ...t,
              messages: t.messages.map((m) =>
                m.id === feedbackMsgId ? { ...m, feedback: 'down' } : m
              ),
            }
      )
    );
    setFeedbackMsgId(null);
    showToast('Thanks for your feedback');
  };

  const handleClearCurrentChat = () => {
    setMoreMenuOpen(false);
    handleStop();
    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThreadId ? { ...t, messages: [], updatedAt: 'Just now' } : t
      )
    );
    showToast('Chat cleared');
  };

  const handleShareChat = () => {
    setMoreMenuOpen(false);
    const transcript = (activeThread?.messages || [])
      .map((m) => `${m.role === 'user' ? 'You' : 'Ziv Think'}: ${m.content}`)
      .join('\n\n');
    navigator.clipboard?.writeText(transcript || 'Ziv Think Chat').catch(() => {});
    showToast('Chat link copied to clipboard');
  };

  const lastAssistantMsg = [...(activeThread?.messages || [])]
    .reverse()
    .find((m) => m.role === 'assistant');

  const densityGap = settings.messageDensity === 'Compact' ? 'gap-3' : 'gap-5';

  return (
    <div className="flex flex-col min-h-screen w-full bg-app-bg">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-app-bg/95 backdrop-blur-sm px-4 lg:px-6 h-14 flex items-center justify-between gap-2 border-b border-transparent">
        <div className="flex items-center gap-2 min-w-0">
          {!sidebarOpen && (
            <button
              type="button"
              aria-label="Open navigation sidebar"
              onClick={() => setSidebarOpen(true)}
              className="inline-flex items-center justify-center w-10 h-10 -ml-2 rounded-full text-app-text hover:bg-app-secondary transition-colors shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}
          <h1 className="text-[17px] font-semibold text-app-text truncate">
            Ziv Think
          </h1>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            aria-label="New chat"
            onClick={() => createNewThread(true)}
            className="inline-flex items-center justify-center w-10 h-10 rounded-full text-app-text hover:bg-app-secondary transition-colors"
          >
            <SquarePen className="w-5 h-5" />
          </button>

          <div ref={moreRef} className="relative">
            <button
              type="button"
              aria-expanded={moreMenuOpen}
              aria-haspopup="menu"
              aria-label="More chat options"
              onClick={(e) => {
                e.stopPropagation();
                setMoreMenuOpen((v) => !v);
              }}
              className="inline-flex items-center justify-center w-10 h-10 rounded-full text-app-text hover:bg-app-secondary transition-colors"
            >
              <MoreVertical className="w-5 h-5" />
            </button>

            {moreMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-1 z-50 w-48 rounded-2xl bg-app-surface border border-app-border p-1.5 shadow-lg flex flex-col gap-0.5"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleShareChat}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] text-app-text hover:bg-app-secondary transition-colors"
                >
                  <Share className="w-4 h-4 text-app-muted" />
                  <span>Share chat</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    if (lastAssistantMsg) handleCopy(lastAssistantMsg);
                    setMoreMenuOpen(false);
                    showToast('Response copied');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] text-app-text hover:bg-app-secondary transition-colors"
                >
                  <Copy className="w-4 h-4 text-app-muted" />
                  <span>Copy response</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleClearCurrentChat}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] text-error hover:bg-error-container/40 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Clear chat</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Thread */}
      <main className="flex-1 overflow-y-auto px-4 lg:px-8 pt-2 pb-36 flex flex-col items-center">
        <div className={`w-full max-w-3xl flex flex-col ${densityGap}`}>
          {(!activeThread || activeThread.messages.length === 0) ? (
            <div className="flex flex-col items-center justify-center text-center py-24 gap-2">
              <p className="text-[22px] font-bold text-app-text">
                What can I help with?
              </p>
              <p className="text-[14px] text-app-muted">
                Ask a question in English or தமிழ், or attach a file to start.
              </p>
            </div>
          ) : (
            activeThread.messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl bg-app-secondary text-app-text px-4 py-2.5 flex flex-col gap-1.5">
                      {msg.attachment && (
                        <div className="flex items-center gap-2 text-[12px] text-app-muted">
                          {msg.attachment.isImage && msg.attachment.previewUrl ? (
                            <img
                              src={msg.attachment.previewUrl}
                              alt={msg.attachment.name}
                              className="w-12 h-12 rounded-lg object-cover"
                            />
                          ) : (
                            <FileText className="w-4 h-4 shrink-0" />
                          )}
                          <span className="truncate font-medium">{msg.attachment.name}</span>
                        </div>
                      )}
                      {msg.tool && (
                        <span className="text-[11px] font-medium text-primary">
                          Tool: {msg.tool}
                        </span>
                      )}
                      <p className="text-[14.5px] leading-relaxed text-pretty whitespace-pre-wrap">
                        {msg.content}
                      </p>
                    </div>
                  </div>
                );
              }

              return (
                <article
                  key={msg.id}
                  className="rounded-2xl bg-app-surface border border-app-border px-4 py-3.5 flex flex-col gap-2.5 shadow-2xs"
                >
                  <div className="flex items-center gap-2">
                    <BrandLogo className="w-6 h-6 rounded-full border border-app-border" />
                    <span className="text-[12.5px] font-semibold text-app-text">Ziv Think</span>
                    {msg.timestamp && (
                      <span className="text-[11px] text-app-muted">· {msg.timestamp}</span>
                    )}
                  </div>

                  {msg.thinkingSteps && msg.thinkingSteps.length > 0 && (
                    <ThinkingRailTree
                      steps={msg.thinkingSteps}
                      durationSec={msg.thinkingDurationSec}
                      isStreaming={msg.isStreaming}
                      onOpenFile={() => setActiveView('library')}
                    />
                  )}

                  {msg.isError ? (
                    <div className="rounded-xl border border-error/30 bg-error-container/30 px-4 py-3 text-[13.5px] text-error">
                      {msg.content}
                    </div>
                  ) : msg.content ? (
                    <MarkdownText
                      content={msg.content}
                      monospaceCode={settings.monospaceCode}
                    />
                  ) : msg.isStreaming ? (
                    <p className="text-[14px] text-app-muted">Writing response...</p>
                  ) : null}

                  {!msg.isStreaming && !msg.isError && msg.content && (
                    <div className="flex items-center gap-0.5 pt-0.5">
                      <button
                        type="button"
                        aria-label="Copy response"
                        onClick={() => handleCopy(msg)}
                        className={`w-9 h-9 rounded-full inline-flex items-center justify-center transition-colors hover:bg-app-secondary ${
                          copiedId === msg.id ? 'text-primary' : 'text-app-muted'
                        }`}
                      >
                        {copiedId === msg.id ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        aria-label="Read aloud"
                        onClick={() => handleSpeak(msg)}
                        className={`w-9 h-9 rounded-full inline-flex items-center justify-center transition-colors hover:bg-app-secondary ${
                          speakingId === msg.id ? 'text-primary bg-app-secondary' : 'text-app-muted'
                        }`}
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        aria-label="Helpful response"
                        aria-pressed={msg.feedback === 'up'}
                        onClick={() => handleFeedback(msg.id, 'up')}
                        className={`w-9 h-9 rounded-full inline-flex items-center justify-center transition-colors hover:bg-app-secondary ${
                          msg.feedback === 'up' ? 'text-primary bg-app-secondary' : 'text-app-muted'
                        }`}
                      >
                        <ThumbsUp className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        aria-label="Unhelpful response"
                        aria-pressed={msg.feedback === 'down'}
                        onClick={() => handleFeedback(msg.id, 'down')}
                        className={`w-9 h-9 rounded-full inline-flex items-center justify-center transition-colors hover:bg-app-secondary ${
                          msg.feedback === 'down' ? 'text-primary bg-app-secondary' : 'text-app-muted'
                        }`}
                      >
                        <ThumbsDown className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        aria-label="Regenerate response"
                        onClick={() => {
                          const list = activeThread?.messages || [];
                          const idx = list.findIndex((m) => m.id === msg.id);
                          const prevUser =
                            idx > 0
                              ? [...list.slice(0, idx)].reverse().find((m) => m.role === 'user')
                              : null;
                          if (prevUser) {
                            void sendMessage({
                              text: prevUser.content,
                              tool: prevUser.tool || null,
                              attachment: null,
                            });
                          }
                        }}
                        className="w-9 h-9 rounded-full inline-flex items-center justify-center text-app-muted transition-colors hover:bg-app-secondary hover:text-app-text"
                      >
                        <RefreshCw className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </article>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>
      </main>

      {/* Bottom Floating PromptBox */}
      <div className="sticky bottom-0 z-20 bg-gradient-to-t from-app-bg via-app-bg to-transparent px-4 lg:px-8 pt-2 pb-4 flex justify-center">
        <div className="w-full max-w-3xl">
          <PromptComposer
            placeholder="Ask anything..."
            isStreaming={isStreaming}
            onStop={handleStop}
            onSend={(p) => void sendMessage(p)}
          />
        </div>
      </div>

      {/* Feedback Bottom Sheet */}
      {feedbackMsgId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="feedback-sheet-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFeedbackMsgId(null);
          }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/40 dark:bg-slate-950/60 p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-md bg-app-surface rounded-t-3xl sm:rounded-2xl border border-app-border px-5 pt-3 pb-6 flex flex-col gap-4 shadow-xl">
            <div className="w-10 h-1 rounded-full bg-app-border mx-auto sm:hidden" aria-hidden="true" />
            <div className="flex items-center justify-between gap-2">
              <h2 id="feedback-sheet-title" className="text-[16px] font-semibold text-app-text">
                Provide additional feedback
              </h2>
              <button
                type="button"
                aria-label="Close feedback"
                onClick={() => setFeedbackMsgId(null)}
                className="w-9 h-9 rounded-full inline-flex items-center justify-center text-app-muted hover:bg-app-secondary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2" role="group" aria-label="Feedback reasons">
              {FEEDBACK_REASONS.map((reason) => {
                const active = selectedReasons.includes(reason);
                return (
                  <button
                    key={reason}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setSelectedReasons((prev) =>
                        active ? prev.filter((r) => r !== reason) : [...prev, reason]
                      )
                    }
                    className={`rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
                      active
                        ? 'bg-primary-container border-primary text-on-primary-container'
                        : 'bg-app-bg border-app-border text-app-text hover:bg-app-secondary'
                    }`}
                  >
                    {reason}
                  </button>
                );
              })}
            </div>

            <textarea
              rows={2}
              value={feedbackNote}
              onChange={(e) => setFeedbackNote(e.target.value)}
              placeholder="Tell us more... (optional)"
              className="w-full resize-none rounded-xl border border-app-border bg-app-secondary px-3 py-2 text-[14px] text-app-text placeholder:text-app-muted focus:outline-none focus:border-primary"
            />

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setFeedbackMsgId(null)}
                className="min-h-10 rounded-full px-4 text-[13px] font-semibold text-app-muted hover:bg-app-secondary transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submitFeedback}
                className="min-h-10 rounded-full px-5 bg-primary text-on-primary hover:bg-primary-dark text-[13px] font-semibold transition-colors"
              >
                Submit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
