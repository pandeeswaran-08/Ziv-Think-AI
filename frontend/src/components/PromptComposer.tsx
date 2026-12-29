import React, { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronsUpDown,
  Compass,
  FileText,
  Globe,
  Lightbulb,
  Mic,
  MicOff,
  Paperclip,
  PenLine,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AttachmentItem } from '../types';
import { formatFileSize } from '../utils/api';

interface PromptComposerProps {
  placeholder?: string;
  isStreaming?: boolean;
  onStop?: () => void;
  onSend: (payload: {
    text: string;
    tool: string | null;
    attachment: AttachmentItem | null;
  }) => void;
  autoFocus?: boolean;
}

interface PromptMode {
  id: string;
  label: string;
  placeholder: string;
  tool: string | null;
  icon: typeof Sparkles;
}

const PROMPT_MODES: PromptMode[] = [
  {
    id: 'ask',
    label: 'ZIV Chat',
    placeholder: 'Ask Ziv Think...',
    tool: null,
    icon: Sparkles,
  },
  {
    id: 'searchWeb',
    label: 'Web & Wiki',
    placeholder: 'Search web & wiki...',
    tool: 'Search',
    icon: Globe,
  },
  {
    id: 'writeCode',
    label: 'Write & Code',
    placeholder: 'Write or code...',
    tool: 'Write',
    icon: PenLine,
  },
  {
    id: 'deepResearch',
    label: 'Deep Search',
    placeholder: 'Deep research topic...',
    tool: 'Deep Search',
    icon: Compass,
  },
  {
    id: 'thinkLonger',
    label: 'Think',
    placeholder: 'Think step by step...',
    tool: 'Think',
    icon: Lightbulb,
  },
];

type SpeechRecognitionEventLike = {
  resultIndex?: number;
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

function describeSpeechError(code?: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission blocked. Allow mic access in browser site settings.';
    case 'audio-capture':
      return 'No microphone detected. Check your headset or Windows Sound settings.';
    case 'no-speech':
      return 'No speech heard. Please try again and speak closer to the mic.';
    case 'network':
      return 'Browser speech service unreachable (check internet or try Chrome/Edge).';
    case 'language-not-supported':
      return 'Selected voice language is not supported by this browser.';
    case 'aborted':
      return '';
    default:
      return 'Microphone unavailable. Please check browser permissions.';
  }
}

function AnimatedMorphPlaceholder({ text }: { text: string }) {
  const letters = text.split('');
  return (
    <span className="inline-flex overflow-hidden whitespace-nowrap">
      {letters.map((letter, index) => (
        <span
          key={`${text}-${index}`}
          style={{ animationDelay: `${index * 15}ms` }}
          className="morph-letter"
        >
          {letter === ' ' ? '\u00A0' : letter}
        </span>
      ))}
    </span>
  );
}

export function PromptComposer({
  placeholder = 'Ask Ziv Think...',
  isStreaming = false,
  onStop,
  onSend,
  autoFocus = false,
}: PromptComposerProps) {
  const { settings } = useApp();
  const inputId = useId();
  const [text, setText] = useState('');
  const [attachment, setAttachment] = useState<AttachmentItem | null>(null);
  const [modeIndex, setModeIndex] = useState(0);
  const [listening, setListening] = useState(false);
  const [voiceHint, setVoiceHint] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recRef = useRef<{ stop: () => void } | null>(null);
  const baseTextRef = useRef('');
  const hintTimerRef = useRef<number | null>(null);

  const currentMode = PROMPT_MODES[modeIndex];
  const ModeIcon = currentMode.icon;
  const activePlaceholder =
    modeIndex === 0 && placeholder !== 'Ask anything...'
      ? placeholder
      : currentMode.placeholder;

  const showHint = (msg: string | null, isErr = false, clearAfterMs = 0) => {
    if (hintTimerRef.current) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
    setVoiceHint(msg);
    setVoiceError(isErr);
    if (msg && clearAfterMs > 0) {
      hintTimerRef.current = window.setTimeout(() => {
        setVoiceHint(null);
        setVoiceError(false);
      }, clearAfterMs);
    }
  };

  useEffect(() => {
    if (autoFocus) {
      textareaRef.current?.focus();
    }
  }, [autoFocus]);

  useEffect(() => {
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
      if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [text]);

  const cycleMode = () => {
    setModeIndex((prev) => (prev + 1) % PROMPT_MODES.length);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isImage = file.type.startsWith('image/');
    const isText =
      file.type.startsWith('text/') ||
      /\.(md|txt|csv|json|html|htm|log)$/i.test(file.name);

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (isImage && typeof result === 'string') {
        setAttachment({
          id: `${Date.now()}`,
          name: file.name,
          mimeType: file.type || 'image/png',
          sizeLabel: formatFileSize(file.size),
          isImage: true,
          previewUrl: result,
          data: result.split(',')[1] || '',
        });
      } else if (file.type === 'application/pdf' && typeof result === 'string') {
        setAttachment({
          id: `${Date.now()}`,
          name: file.name,
          mimeType: 'application/pdf',
          sizeLabel: formatFileSize(file.size),
          isImage: false,
          data: result.split(',')[1] || '',
        });
      } else if (isText && typeof result === 'string') {
        setAttachment({
          id: `${Date.now()}`,
          name: file.name,
          mimeType: file.type || 'text/plain',
          sizeLabel: formatFileSize(file.size),
          isImage: false,
          textContent: result,
        });
      } else {
        setAttachment({
          id: `${Date.now()}`,
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeLabel: formatFileSize(file.size),
          isImage: false,
        });
      }
    };

    if (isText) reader.readAsText(file);
    else reader.readAsDataURL(file);
    e.target.value = '';
  };

  const toggleVoiceInput = () => {
    if (listening) {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      showHint(null);
      return;
    }

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      showHint('Voice input requires HTTPS or http://localhost.', true, 4200);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SR) {
      showHint('Voice input requires Chrome or Edge (Web Speech API not supported here).', true, 4200);
      return;
    }

    try {
      baseTextRef.current = text.trim();
      const recognition = new SR();
      recognition.lang = settings.preferredLanguage === 'தமிழ் (Tamil)' ? 'ta-IN' : 'en-IN';
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setListening(true);
        const langLabel = recognition.lang === 'ta-IN' ? 'Tamil' : 'English';
        showHint(`Listening (${langLabel})... Tap mic again to stop.`);
      };

      recognition.onresult = (event) => {
        let finalText = '';
        let interimText = '';
        for (let i = 0; i < event.results.length; i += 1) {
          const item = event.results[i];
          const chunk = item?.[0]?.transcript || '';
          if (item?.isFinal) finalText += chunk;
          else interimText += chunk;
        }
        const spoken = `${finalText} ${interimText}`.replace(/\s+/g, ' ').trim();
        if (spoken) {
          setText(baseTextRef.current ? `${baseTextRef.current} ${spoken}` : spoken);
        }
      };

      recognition.onerror = (event) => {
        setListening(false);
        const msg = describeSpeechError(event?.error);
        if (msg) showHint(msg, true, 4500);
        else showHint(null);
      };

      recognition.onend = () => {
        setListening(false);
        setVoiceError((wasErr) => {
          if (!wasErr) setVoiceHint(null);
          return wasErr;
        });
      };

      recRef.current = recognition;
      recognition.start();
    } catch (err) {
      setListening(false);
      const msg = err instanceof Error ? err.message : 'Unable to start microphone.';
      showHint(`Mic error: ${msg}`, true, 4200);
    }
  };

  const submit = () => {
    if (isStreaming) return;
    const trimmed = text.trim();
    if (!trimmed && !attachment) return;
    onSend({
      text: trimmed,
      tool: currentMode.tool,
      attachment,
    });
    setText('');
    setAttachment(null);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const canSend = text.trim().length > 0 || attachment !== null;

  return (
    <div className="flex flex-col gap-2 w-full">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.pdf,.docx,.txt,.md,.csv,.json,.html"
        onChange={handleFileChange}
        hidden
      />

      {voiceHint && (
        <p
          role={voiceError ? 'alert' : 'status'}
          className={`text-[12px] font-medium px-3 flex items-center gap-1.5 ${
            voiceError ? 'text-error' : 'text-primary'
          }`}
        >
          {listening && !voiceError && (
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse shrink-0" />
          )}
          <span>{voiceHint}</span>
        </p>
      )}

      {/* Attachment Preview Chip */}
      {attachment && (
        <div className="px-1 flex items-center gap-2">
          <div className="relative inline-flex items-center gap-2 rounded-2xl bg-app-surface p-1.5 pr-8 border border-app-border shadow-sm">
            {attachment.isImage && attachment.previewUrl ? (
              <img
                src={attachment.previewUrl}
                alt={attachment.name}
                className="w-10 h-10 rounded-xl object-cover"
              />
            ) : (
              <span className="w-9 h-9 rounded-xl bg-primary-container text-on-primary-container inline-flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </span>
            )}
            <div className="min-w-0">
              <p className="text-[12px] font-semibold text-app-text max-w-[180px] truncate">
                {attachment.name}
              </p>
              <p className="text-[11px] text-app-muted tabular-nums">
                {attachment.sizeLabel}
              </p>
            </div>
            <button
              type="button"
              aria-label="Remove attachment"
              onClick={() => setAttachment(null)}
              className="absolute right-1.5 top-1.5 w-5 h-5 rounded-full bg-app-secondary text-app-text inline-flex items-center justify-center hover:bg-app-border transition-colors"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Morphing InputSwitch Pill */}
      <div className="w-full bg-app-secondary border border-app-border rounded-[28px] p-1.5 flex items-center gap-1.5 shadow-sm transition-colors">
        {/* Left Mode-Switch Pill Button */}
        <button
          type="button"
          onClick={cycleMode}
          aria-label={`Switch Ziv Think mode (current: ${currentMode.label})`}
          title={`Mode: ${currentMode.label} — click to switch`}
          className="bg-app-surface h-11 px-3 rounded-full flex items-center justify-center gap-1 shadow-sm cursor-pointer active:scale-90 transition-transform duration-150 shrink-0 overflow-hidden"
        >
          <span key={currentMode.id} className="morph-icon inline-flex items-center justify-center">
            <ModeIcon
              className={`w-[18px] h-[18px] ${
                currentMode.tool ? 'text-primary' : 'text-app-text'
              }`}
            />
          </span>
          <ChevronsUpDown className="w-3 h-3 text-app-muted shrink-0" />
        </button>

        {/* Center Transparent Input + Animated Letter-by-Letter Placeholder */}
        <div className="flex-1 relative min-w-0 flex items-center">
          {!text && (
            <div className="absolute left-0 inset-y-0 w-full flex items-center pointer-events-none pl-2 overflow-hidden text-[14.5px] text-app-muted">
              <AnimatedMorphPlaceholder key={currentMode.id} text={activePlaceholder} />
            </div>
          )}
          <label htmlFor={inputId} className="sr-only">
            {activePlaceholder}
          </label>
          <textarea
            id={inputId}
            ref={textareaRef}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            className="w-full resize-none border-0 bg-transparent pl-2 pr-2 py-2.5 text-[14.5px] leading-snug text-app-text focus:outline-none focus:ring-0 min-h-[40px] max-h-32"
          />
        </div>

        {/* Right Send / Stop Pill Button */}
        {isStreaming ? (
          <button
            type="button"
            aria-label="Stop generation"
            onClick={onStop}
            className="h-11 w-11 rounded-full bg-error text-white flex items-center justify-center shadow-sm cursor-pointer active:scale-95 transition-transform duration-150 shrink-0"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>
        ) : (
          <button
            type="button"
            disabled={!canSend}
            aria-label="Send prompt"
            onClick={submit}
            className={`h-11 w-11 rounded-full flex items-center justify-center shadow-sm cursor-pointer active:scale-95 transition-all duration-150 shrink-0 disabled:cursor-not-allowed ${
              canSend
                ? 'bg-primary text-on-primary hover:bg-primary-dark'
                : 'bg-app-surface text-app-muted opacity-80'
            }`}
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Subtle Utility Strip (Attach, Voice & Live Mode Pill) */}
      <div className="flex items-center justify-between px-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Attach file or image"
            onClick={() => fileInputRef.current?.click()}
            className="h-8 px-2.5 rounded-full inline-flex items-center gap-1.5 text-[12px] font-medium text-app-muted hover:text-app-text hover:bg-app-secondary transition-colors"
          >
            <Paperclip className="w-3.5 h-3.5" />
            <span>Attach</span>
          </button>

          <button
            type="button"
            aria-label="Voice input in English or Tamil"
            aria-pressed={listening}
            onClick={toggleVoiceInput}
            className={`h-8 px-2.5 rounded-full inline-flex items-center gap-1.5 text-[12px] font-medium transition-colors ${
              listening
                ? 'bg-primary-container text-on-primary-container'
                : 'text-app-muted hover:text-app-text hover:bg-app-secondary'
            }`}
          >
            {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            <span>{listening ? 'Stop' : 'Voice'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={cycleMode}
          className={`h-6 px-2.5 rounded-full inline-flex items-center gap-1.5 text-[11px] font-medium transition-colors ${
            currentMode.tool
              ? 'bg-primary-container text-on-primary-container'
              : 'bg-app-secondary text-app-muted hover:text-app-text'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              currentMode.tool ? 'bg-primary' : 'bg-app-muted'
            }`}
          />
          <span>{currentMode.label}</span>
        </button>
      </div>
    </div>
  );
}
