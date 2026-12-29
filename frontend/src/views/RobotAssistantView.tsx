import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  ChevronDown,
  Menu,
  Mic,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { RobotMascotSvg } from '../components/RobotMascotSvg';
import { useApp } from '../context/AppContext';
import { ROBOT_AGENTS } from '../data/seedData';
import { speakTextWithBrowser, stopBrowserSpeech, streamChatCompletion } from '../utils/api';

type RobotStatus = 'idle' | 'listening' | 'thinking' | 'speaking';

interface VoiceMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
}

const STATUS_LABELS: Record<RobotStatus, string> = {
  idle: 'Voice ready',
  listening: 'Listening...',
  thinking: 'Thinking...',
  speaking: 'Speaking...',
};

const CTA_LABELS: Record<RobotStatus, string> = {
  idle: 'Tap to speak',
  listening: 'Listening...',
  thinking: 'Thinking...',
  speaking: 'Speaking...',
};

type SpeechRecognitionEventLike = {
  results: ArrayLike<{
    isFinal?: boolean;
    0: { transcript: string };
  }>;
};

type SpeechRecognitionErrorLike = {
  error?: string;
};

type SpeechRecognitionCtor = new () => {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: SpeechRecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function describeRobotSpeechError(code?: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission blocked. Allow mic access in browser site settings.';
    case 'audio-capture':
      return 'No microphone detected. Check your headset or Windows Sound input device.';
    case 'no-speech':
      return 'No speech heard. Tap the mic and speak clearly.';
    case 'network':
      return 'Speech recognition service unreachable. Use Chrome/Edge with internet access.';
    case 'language-not-supported':
      return 'Selected language is not supported by browser speech recognition.';
    case 'aborted':
      return '';
    default:
      return 'Could not start microphone. Please check permissions and try again.';
  }
}

export function RobotAssistantView() {
  const { sidebarOpen, setSidebarOpen, settings } = useApp();

  const [messages, setMessages] = useState<VoiceMessage[]>([
    {
      id: 1,
      role: 'assistant',
      content: "Hey! I'm ZIV, your personal AI voice assistant. What can I help you with today?",
    },
  ]);
  const [status, setStatus] = useState<RobotStatus>('idle');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [visorPinned, setVisorPinned] = useState(false);
  const [activeAgent, setActiveAgent] = useState<string>('ZIV General');
  const [micError, setMicError] = useState<string | null>(null);
  const [interimTranscript, setInterimTranscript] = useState<string>('');

  const recRef = useRef<{ stop: () => void } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const preferredLangCode =
    activeAgent === 'Tamil Voice Concierge' || settings.preferredLanguage === 'தமிழ் (Tamil)'
      ? 'ta-IN'
      : 'en-IN';

  useEffect(() => {
    return () => {
      stopBrowserSpeech();
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
      abortRef.current?.abort();
    };
  }, []);

  const visorOpen =
    visorPinned || status === 'listening' || status === 'thinking' || status === 'speaking';

  const speak = (text: string) => {
    if (!voiceEnabled) {
      setStatus('idle');
      return;
    }
    const ok = speakTextWithBrowser(text, {
      speed: settings.speechSpeed,
      lang: preferredLangCode,
      onStart: () => setStatus('speaking'),
      onEnd: () => setStatus('idle'),
    });
    if (!ok) setStatus('idle');
  };

  const stopVoice = () => {
    stopBrowserSpeech();
    try {
      recRef.current?.stop();
    } catch {
      // ignore
    }
    abortRef.current?.abort();
    setStatus('idle');
  };

  const sendVoicePrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || status === 'thinking') return;

    const userMsg: VoiceMessage = { id: Date.now(), role: 'user', content: trimmed };
    const assistantId = Date.now() + 1;
    setMessages((prev) => [...prev, userMsg]);
    setStatus('thinking');

    const history = messages.map((m) => ({ role: m.role, content: m.content }));
    let reply = '';

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    await streamChatCompletion({
      message: trimmed,
      history,
      agent: activeAgent,
      settings,
      voiceMode: true,
      signal: controller.signal,
      onText: (delta) => {
        reply += delta;
        setMessages((prev) => {
          const exists = prev.some((m) => m.id === assistantId);
          if (exists) {
            return prev.map((m) => (m.id === assistantId ? { ...m, content: reply } : m));
          }
          return [...prev, { id: assistantId, role: 'assistant', content: reply }];
        });
      },
      onDone: () => {
        if (reply.trim()) {
          speak(reply);
        } else {
          setStatus('idle');
        }
      },
      onError: (errMsg) => {
        setMessages((prev) => [
          ...prev,
          { id: assistantId, role: 'assistant', content: errMsg },
        ]);
        setStatus('idle');
      },
    });
  };

  const toggleListening = () => {
    setMicError(null);
    setInterimTranscript('');
    if (status === 'listening') {
      stopVoice();
      return;
    }
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setMicError('Voice input requires HTTPS or http://localhost.');
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SR) {
      setMicError('Voice input is not supported in this browser. Open in Chrome/Edge or tap a quick prompt below.');
      return;
    }

    try {
      stopBrowserSpeech();
      const recognition = new SR();
      recognition.lang = preferredLangCode;
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      let sentFinal = false;
      recognition.onstart = () => {
        setStatus('listening');
        setMicError(null);
      };
      recognition.onresult = (e) => {
        let finalText = '';
        let interimText = '';
        for (let i = 0; i < e.results.length; i += 1) {
          const item = e.results[i];
          const chunk = item?.[0]?.transcript || '';
          if (item?.isFinal) finalText += chunk;
          else interimText += chunk;
        }
        const cleanFinal = finalText.trim();
        const cleanInterim = interimText.trim();
        setInterimTranscript(cleanInterim);
        if (cleanFinal && !sentFinal) {
          sentFinal = true;
          setInterimTranscript('');
          void sendVoicePrompt(cleanFinal);
        }
      };
      recognition.onerror = (e) => {
        setInterimTranscript('');
        setStatus('idle');
        const msg = describeRobotSpeechError(e?.error);
        if (msg) setMicError(msg);
      };
      recognition.onend = () => {
        setInterimTranscript('');
        setStatus((curr) => (curr === 'listening' ? 'idle' : curr));
      };
      recRef.current = recognition;
      recognition.start();
    } catch (err) {
      setStatus('idle');
      setMicError(err instanceof Error ? `Mic error: ${err.message}` : 'Unable to start microphone.');
    }
  };

  const handleAgentChange = (nextAgent: string) => {
    setActiveAgent(nextAgent);
    const msg = `Switched to ${nextAgent}. Tap the mic whenever you are ready.`;
    setMessages((prev) => [...prev, { id: Date.now(), role: 'assistant', content: msg }]);
    speak(msg);
  };

  const handleReset = () => {
    stopVoice();
    setMessages([
      {
        id: Date.now(),
        role: 'assistant',
        content: 'Voice session reset. Tap the mic anytime!',
      },
    ]);
  };

  const activeVoice = status === 'listening' || status === 'speaking' || status === 'thinking';

  return (
    <div className="flex flex-col min-h-screen w-full bg-app-bg">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-app-bg/95 backdrop-blur-sm border-b border-app-border px-4 lg:px-6 h-14 flex items-center justify-between gap-2">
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
          <h1 className="text-[17px] font-semibold text-app-text truncate">Ziv Think</h1>
          <span className="text-[12px] font-medium text-app-muted">· Voice</span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            aria-label="Toggle voice output"
            aria-pressed={voiceEnabled}
            onClick={() => {
              const next = !voiceEnabled;
              setVoiceEnabled(next);
              if (!next) stopVoice();
            }}
            className="inline-flex items-center justify-center w-10 h-10 rounded-full text-app-muted hover:bg-app-secondary hover:text-app-text transition-colors"
          >
            {voiceEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </button>
          <button
            type="button"
            aria-label="Reset conversation"
            onClick={handleReset}
            className="inline-flex items-center justify-center w-10 h-10 rounded-full text-app-muted hover:bg-app-secondary hover:text-app-text transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Layout: stacked on mobile, balanced 2-column stage on desktop */}
      <main className="flex-1 px-4 lg:px-8 pt-4 pb-32 flex justify-center">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Agent Select + Companion Robot Stage */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            {/* Active Agent Dropdown */}
            <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-app-border bg-app-surface px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 shrink-0">
                <Zap className="w-4 h-4 text-primary" />
                <label
                  htmlFor="robot-agent-select"
                  className="text-[12px] font-medium text-app-muted"
                >
                  Agent
                </label>
              </div>
              <div className="relative flex-1 min-w-0 flex items-center">
                <select
                  id="robot-agent-select"
                  value={activeAgent}
                  onChange={(e) => handleAgentChange(e.target.value)}
                  className="appearance-none w-full rounded-xl bg-app-bg border border-app-border pl-3 pr-8 py-1.5 text-[12px] font-medium text-app-text cursor-pointer focus:border-primary focus:outline-none transition-colors"
                >
                  {ROBOT_AGENTS.map((a) => (
                    <option key={a.value} value={a.value}>
                      {a.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 w-4 h-4 text-app-muted" />
              </div>
            </div>

            {/* Companion Robot Stage */}
            <section
              aria-label="Companion robot stage"
              className="rounded-3xl border border-app-border bg-app-surface px-4 pt-3.5 pb-4 flex flex-col items-center gap-2.5"
            >
              <div className="w-full flex items-center justify-between px-1">
                <span className="text-[12px] font-medium text-app-muted">
                  {STATUS_LABELS[status]}
                </span>
                {(status === 'listening' || status === 'speaking') && (
                  <div className="flex items-center gap-0.5 h-3.5" aria-hidden="true">
                    <span className="w-0.5 h-3 rounded-full bg-primary voice-bar" style={{ animationDelay: '0ms' }} />
                    <span className="w-0.5 h-3.5 rounded-full bg-primary voice-bar" style={{ animationDelay: '140ms' }} />
                    <span className="w-0.5 h-2.5 rounded-full bg-primary voice-bar" style={{ animationDelay: '280ms' }} />
                    <span className="w-0.5 h-3.5 rounded-full bg-primary voice-bar" style={{ animationDelay: '100ms' }} />
                  </div>
                )}
              </div>

              <RobotMascotSvg
                visorOpen={visorOpen}
                onToggleVisor={() => setVisorPinned((v) => !v)}
                sizeClass="max-w-[185px] lg:max-w-[220px]"
              />

              <p className="text-[12px] text-app-muted">
                {interimTranscript
                  ? `"${interimTranscript}"`
                  : visorPinned
                    ? 'Visor open · ZIV Assistant'
                    : 'Tap robot to lift visor'}
              </p>
            </section>

            {micError && (
              <div
                role="alert"
                className="rounded-2xl border border-error/30 bg-error-container/30 px-3.5 py-2.5 text-[12px] font-medium text-error"
              >
                {micError}
              </div>
            )}
          </div>

          {/* Right: Voice Transcript & Quick Voice Prompts */}
          <section aria-label="Voice transcript" className="lg:col-span-7 flex flex-col gap-3">
            <div className="flex flex-col gap-2.5">
              {messages.map((m) => {
                const isAssistant = m.role === 'assistant';
                return (
                  <div
                    key={m.id}
                    className={`flex ${isAssistant ? 'justify-start' : 'justify-end'}`}
                  >
                    <div
                      className={
                        isAssistant
                          ? 'max-w-[92%] rounded-2xl rounded-tl-sm border border-app-border bg-app-surface px-4 py-3 text-[14px] text-app-text leading-relaxed'
                          : 'max-w-[85%] rounded-2xl rounded-tr-sm bg-primary px-4 py-2.5 text-[14px] text-on-primary leading-relaxed'
                      }
                    >
                      <p className="whitespace-pre-line">{m.content}</p>
                      {isAssistant && (
                        <button
                          type="button"
                          onClick={() => speak(m.content)}
                          className="mt-1.5 inline-flex items-center gap-1 text-[12px] font-medium text-app-muted hover:text-app-text transition-colors"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Listen</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {status === 'thinking' && (
                <div className="flex justify-start">
                  <div className="rounded-2xl rounded-tl-sm border border-app-border bg-app-surface px-4 py-2.5 text-[13px] text-app-muted">
                    Thinking...
                  </div>
                </div>
              )}
            </div>

            {messages.length <= 1 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {['Explain AI Agents', 'Help me with coding', 'What can you do?'].map(
                  (prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendVoicePrompt(prompt)}
                      className="min-h-9 rounded-full border border-app-border bg-app-surface px-3.5 text-[12px] font-medium text-app-text hover:bg-app-secondary transition-colors"
                    >
                      {prompt === 'Help me with coding' ? 'Coding help' : prompt}
                    </button>
                  )
                )}
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Sticky Voice Assistant Dock */}
      <div className="sticky bottom-0 z-20 px-4 lg:px-8 pb-4 pt-2 bg-gradient-to-t from-app-bg via-app-bg to-transparent flex justify-center">
        <div className="w-full max-w-md rounded-3xl border border-app-border bg-app-surface px-4 py-2.5 shadow-sm flex items-center justify-between gap-3">
          <button
            type="button"
            aria-label="Toggle robot visor"
            onClick={() => setVisorPinned((v) => !v)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-app-border bg-app-secondary text-app-text hover:bg-app-border/60 transition-colors active:scale-95 shrink-0"
          >
            <Bot className="w-5 h-5" />
          </button>

          <button
            type="button"
            aria-label="Tap to speak with ZIV"
            aria-pressed={status === 'listening'}
            onClick={toggleListening}
            className="inline-flex h-12 px-6 items-center justify-center gap-2 rounded-full bg-primary text-on-primary shadow-sm hover:bg-primary-dark transition-all active:scale-95"
          >
            <Mic className="w-5 h-5" />
            <span className="text-[13px] font-semibold whitespace-nowrap">
              {CTA_LABELS[status]}
            </span>
          </button>

          <button
            type="button"
            disabled={!activeVoice}
            aria-label="Stop voice assistant"
            onClick={stopVoice}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-app-border bg-app-secondary text-app-muted hover:text-app-text transition-colors disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
          >
            <Square className="w-4 h-4 fill-current" />
          </button>
        </div>
      </div>
    </div>
  );
}
