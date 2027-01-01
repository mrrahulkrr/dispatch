'use client';

import React from 'react';

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      return (
        <a
          key={idx}
          href={link[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
        >
          {link[1]}
        </a>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function FormattedText({
  text,
  className = 'max-w-[68ch] space-y-2 text-sm leading-relaxed text-foreground/85',
}: {
  text?: string | null;
  className?: string;
}) {
  if (!text) return null;

  const lines = text.split(/\r?\n/);
  const blocks: Array<{ type: 'p' | 'ul' | 'h'; lines: string[] }> = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const heading = trimmed.match(/^#{1,6}\s+(.+)$/);
    if (heading) {
      blocks.push({ type: 'h', lines: [heading[1].replace(/\*\*/g, '')] });
      continue;
    }
    const isBullet = /^([-*]|\d+\.)\s+/.test(trimmed);
    const cleaned = isBullet ? trimmed.replace(/^([-*]|\d+\.)\s+/, '') : trimmed;
    const last = blocks[blocks.length - 1];

    if (isBullet) {
      if (last && last.type === 'ul') {
        last.lines.push(cleaned);
      } else {
        blocks.push({ type: 'ul', lines: [cleaned] });
      }
    } else {
      blocks.push({ type: 'p', lines: [cleaned] });
    }
  }

  return (
    <div className={`space-y-2 ${className}`}>
      {blocks.map((block, idx) =>
        block.type === 'ul' ? (
          <ul key={idx} className="list-disc pl-5 space-y-1">
            {block.lines.map((li, liIdx) => (
              <li key={liIdx}>{renderInlineBold(li)}</li>
            ))}
          </ul>
        ) : block.type === 'h' ? (
          <h4
            key={idx}
            className="pt-1.5 font-display text-[15px] font-semibold leading-snug tracking-[-0.01em] text-foreground"
          >
            {renderInlineBold(block.lines[0])}
          </h4>
        ) : (
          <p key={idx}>{renderInlineBold(block.lines.join(' '))}</p>
        )
      )}
    </div>
  );
}
