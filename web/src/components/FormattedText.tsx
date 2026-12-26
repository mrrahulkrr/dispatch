'use client';

import React from 'react';

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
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
  const blocks: Array<{ type: 'p' | 'ul'; lines: string[] }> = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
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
        ) : (
          <p key={idx}>{renderInlineBold(block.lines.join(' '))}</p>
        )
      )}
    </div>
  );
}
