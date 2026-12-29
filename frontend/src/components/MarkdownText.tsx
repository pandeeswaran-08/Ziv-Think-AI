import React from 'react';
import { Check, Copy } from 'lucide-react';

interface MarkdownTextProps {
  content: string;
  monospaceCode?: boolean;
}

function renderInline(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const regex = /(\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    if (raw.startsWith('[') && raw.includes('](')) {
      const sep = raw.indexOf('](');
      const label = raw.slice(1, sep);
      const href = raw.slice(sep + 2, -1);
      tokens.push(
        <a
          key={match.index}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="underline decoration-primary/60 underline-offset-2 text-primary hover:opacity-80 font-medium"
        >
          {label}
        </a>
      );
    } else if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push(
        <strong key={match.index} className="font-semibold text-app-text">
          {raw.slice(2, -2)}
        </strong>
      );
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push(
        <code
          key={match.index}
          className="px-1.5 py-0.5 rounded-md bg-app-secondary border border-app-border/60 font-mono text-[12.5px] text-app-text"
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
    <div className="my-1.5 rounded-xl overflow-hidden border border-app-border bg-app-secondary/80">
      <div className="flex items-center justify-between px-3.5 py-1.5 border-b border-app-border text-[11.5px] text-app-muted">
        <span className="font-medium uppercase tracking-wide">{lang || 'code'}</span>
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
        className={`p-3.5 overflow-x-auto text-[13px] leading-relaxed text-app-text ${
          monospaceCode ? 'font-mono' : 'font-sans'
        }`}
      >
        <code>{code}</code>
      </pre>
    </div>
  );
}

type ParsedBlock =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'hr' }
  | { kind: 'quote'; lines: string[] }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: string[] }
  | { kind: 'table'; headers: string[]; rows: string[][] }
  | { kind: 'paragraph'; text: string };

function parseMarkdownBlocks(raw: string): ParsedBlock[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: ParsedBlock[] = [];
  let i = 0;

  const isTableSep = (line: string) => /^\s*\|?(\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/.test(line);
  const splitRow = (line: string) =>
    line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim());

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    if (/^([-*_])\1{2,}$/.test(trimmed)) {
      blocks.push({ kind: 'hr' });
      i++;
      continue;
    }

    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      blocks.push({ kind: 'heading', level: headingMatch[1].length, text: headingMatch[2].trim() });
      i++;
      continue;
    }

    if (trimmed.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const headers = splitRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|')) {
        rows.push(splitRow(lines[i]));
        i++;
      }
      blocks.push({ kind: 'table', headers, rows });
      continue;
    }

    if (/^>\s?/.test(trimmed)) {
      const qLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ kind: 'quote', lines: qLines });
      continue;
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i++;
      }
      blocks.push({ kind: 'ul', items });
      continue;
    }

    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i++;
      }
      blocks.push({ kind: 'ol', items });
      continue;
    }

    const paraLines: string[] = [trimmed];
    i++;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        /^#{1,4}\s+/.test(next) ||
        /^[-*•]\s+/.test(next) ||
        /^\d+[.)]\s+/.test(next) ||
        /^>\s?/.test(next) ||
        /^([-*_])\1{2,}$/.test(next) ||
        (next.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(next);
      i++;
    }
    blocks.push({ kind: 'paragraph', text: paraLines.join('\n') });
  }

  return blocks;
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
    <div className="flex flex-col gap-2.5 text-[14.5px] leading-[1.68] text-app-text text-left">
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

        const blocks = parseMarkdownBlocks(seg.body);
        return blocks.map((block, bIdx) => {
          const key = `blk-${idx}-${bIdx}`;
          if (block.kind === 'hr') {
            return <hr key={key} className="my-1 border-app-border" />;
          }
          if (block.kind === 'heading') {
            const sizeClass =
              block.level === 1
                ? 'text-[17px] font-bold pt-2'
                : block.level === 2
                  ? 'text-[15.5px] font-semibold pt-1.5'
                  : 'text-[14.5px] font-semibold pt-1';
            return (
              <h3 key={key} className={`${sizeClass} text-app-text leading-snug`}>
                {renderInline(block.text)}
              </h3>
            );
          }
          if (block.kind === 'quote') {
            return (
              <blockquote
                key={key}
                className="border-l-2 border-primary/60 pl-3.5 py-0.5 text-app-muted italic space-y-1"
              >
                {block.lines.map((ql, qIdx) => (
                  <p key={qIdx}>{renderInline(ql)}</p>
                ))}
              </blockquote>
            );
          }
          if (block.kind === 'ul') {
            return (
              <ul key={key} className="list-disc pl-5 space-y-1.5 marker:text-app-muted">
                {block.items.map((item, lIdx) => (
                  <li key={lIdx} className="pl-0.5 leading-[1.65]">
                    {renderInline(item)}
                  </li>
                ))}
              </ul>
            );
          }
          if (block.kind === 'ol') {
            return (
              <ol key={key} className="list-decimal pl-5 space-y-1.5 marker:text-app-muted marker:font-medium">
                {block.items.map((item, lIdx) => (
                  <li key={lIdx} className="pl-0.5 leading-[1.65]">
                    {renderInline(item)}
                  </li>
                ))}
              </ol>
            );
          }
          if (block.kind === 'table') {
            return (
              <div key={key} className="overflow-x-auto rounded-xl border border-app-border my-1">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead className="bg-app-secondary/80 border-b border-app-border">
                    <tr>
                      {block.headers.map((h, hIdx) => (
                        <th key={hIdx} className="px-3 py-2 font-semibold text-app-text whitespace-nowrap">
                          {renderInline(h)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-app-border">
                    {block.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-app-secondary/40">
                        {block.headers.map((_, cIdx) => (
                          <td key={cIdx} className="px-3 py-2 text-app-text align-top">
                            {renderInline(row[cIdx] || '')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }
          return (
            <p key={key} className="whitespace-pre-line text-pretty leading-[1.68]">
              {renderInline(block.text)}
            </p>
          );
        });
      })}
    </div>
  );
}
