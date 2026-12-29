import React from 'react';
import { Check, Copy } from 'lucide-react';

interface MarkdownTextProps {
  content: string;
  monospaceCode?: boolean;
}

function renderInline(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push(
        <strong key={match.index} className="font-semibold text-app-text">
          {raw.slice(2, -2)}
        </strong>
      );
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push(
        <code
          key={match.index}
          className="px-1.5 py-0.5 rounded bg-app-secondary font-mono text-[13px] text-app-text"
        >
          {raw.slice(1, -1)}
        </code>
      );
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push(
        <em key={match.index} className="italic">
          {raw.slice(1, -1)}
        </em>
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

function CodeBlock({
  code,
  lang,
  monospaceCode,
}: {
  code: string;
  lang: string;
  monospaceCode: boolean;
}) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = () => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="my-2 rounded-xl overflow-hidden border border-app-border bg-app-secondary/80">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-app-border text-[12px] text-app-muted">
        <span className="font-medium">{lang || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-app-muted hover:text-app-text transition-colors"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre
        className={`p-3 overflow-x-auto text-[13px] leading-relaxed text-app-text ${
          monospaceCode ? 'font-mono' : 'font-sans'
        }`}
      >
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MarkdownText({ content, monospaceCode = true }: MarkdownTextProps) {
  const segments: Array<{ kind: 'text' | 'code'; body: string; lang?: string }> = [];
  const fenceRegex = /```([\w+-]*)\n?([\s\S]*?)```/g;
  let last = 0;
  let m: RegExpExecArray | null;

  while ((m = fenceRegex.exec(content)) !== null) {
    if (m.index > last) {
      segments.push({ kind: 'text', body: content.slice(last, m.index) });
    }
    segments.push({ kind: 'code', lang: m[1] || '', body: m[2].replace(/\n$/, '') });
    last = fenceRegex.lastIndex;
  }
  if (last < content.length) {
    segments.push({ kind: 'text', body: content.slice(last) });
  }

  return (
    <div className="flex flex-col gap-2 text-[14.5px] leading-relaxed text-app-text">
      {segments.map((seg, idx) => {
        if (seg.kind === 'code') {
          return (
            <CodeBlock
              key={`code-${idx}`}
              code={seg.body}
              lang={seg.lang || ''}
              monospaceCode={monospaceCode}
            />
          );
        }

        const blocks = seg.body.split(/\n\n+/);
        return blocks.map((block, bIdx) => {
          const trimmed = block.trim();
          if (!trimmed) return null;
          const lines = trimmed.split('\n');

          // Heading
          if (lines.length === 1 && /^#{1,3}\s+/.test(trimmed)) {
            const headingText = trimmed.replace(/^#{1,3}\s+/, '');
            return (
              <h3 key={`h-${idx}-${bIdx}`} className="text-[15.5px] font-semibold text-app-text pt-1">
                {renderInline(headingText)}
              </h3>
            );
          }

          // Bullet list
          const isBulletList = lines.every((l) => /^[-*•]\s+/.test(l.trim()));
          if (isBulletList) {
            return (
              <ul key={`ul-${idx}-${bIdx}`} className="list-disc pl-5 flex flex-col gap-1.5">
                {lines.map((l, lIdx) => (
                  <li key={lIdx}>{renderInline(l.trim().replace(/^[-*•]\s+/, ''))}</li>
                ))}
              </ul>
            );
          }

          // Numbered list
          const isNumList = lines.every((l) => /^\d+\.\s+/.test(l.trim()));
          if (isNumList) {
            return (
              <ol key={`ol-${idx}-${bIdx}`} className="list-decimal pl-5 flex flex-col gap-1.5">
                {lines.map((l, lIdx) => (
                  <li key={lIdx}>{renderInline(l.trim().replace(/^\d+\.\s+/, ''))}</li>
                ))}
              </ol>
            );
          }

          return (
            <p key={`p-${idx}-${bIdx}`} className="whitespace-pre-line text-pretty">
              {renderInline(trimmed)}
            </p>
          );
        });
      })}
    </div>
  );
}
