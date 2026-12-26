'use client';

import { ExternalLink, ThumbsDown, ThumbsUp } from 'lucide-react';
import clsx from 'clsx';
import type { DigestItem } from '@/lib/api';
import { VerifiedBadge } from '@/components/EvidenceDrawer';
import { FormattedText } from '@/components/FormattedText';

export function DigestItemCard({
  item,
  onInspect,
  chosenRating,
  onFeedback,
}: {
  item: DigestItem;
  onInspect?: () => void;
  chosenRating?: 'useful' | 'not_relevant';
  onFeedback?: (rating: 'useful' | 'not_relevant') => void;
}) {
  return (
    <article className="panel space-y-4 p-5 transition-colors hover:border-border-strong sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        {item.source && <span className="tag">{item.source.replace(/_/g, ' ')}</span>}
        <VerifiedBadge item={item} onInspect={onInspect} />
      </div>

      {item.title && (
        <h3 className="max-w-[60ch] font-serif text-[1.35rem] font-medium leading-[1.18] tracking-[-0.01em] text-foreground text-balance">
          {item.title}
        </h3>
      )}

      <FormattedText
        text={item.summary}
        className="max-w-[68ch] space-y-2 text-[14px] leading-relaxed text-foreground/85"
      />

      {item.impact_note && (
        <div className="border-t border-border-strong pt-4">
          <p className="kicker mb-2">Why it matters</p>
          <FormattedText
            text={item.impact_note}
            className="max-w-[68ch] space-y-2 text-[14px] leading-relaxed text-foreground/90"
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <a
          href={item.source_url || '#'}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground transition-colors hover:text-primary"
        >
          <ExternalLink className="h-3 w-3" aria-hidden="true" /> Primary source
        </a>

        {onFeedback && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onFeedback('useful')}
              aria-pressed={chosenRating === 'useful'}
              className={clsx(
                'btn btn-sm rounded-[2px] border',
                chosenRating === 'useful'
                  ? 'border-mark-foreground/25 bg-mark text-mark-foreground'
                  : 'border-transparent text-muted-foreground hover:border-border-strong hover:bg-secondary hover:text-foreground'
              )}
            >
              <ThumbsUp className="h-3 w-3" aria-hidden="true" /> Useful
            </button>
            <button
              type="button"
              onClick={() => onFeedback('not_relevant')}
              aria-pressed={chosenRating === 'not_relevant'}
              className={clsx(
                'btn btn-sm rounded-[2px] border',
                chosenRating === 'not_relevant'
                  ? 'border-destructive/50 bg-destructive/10 text-destructive'
                  : 'border-transparent text-muted-foreground hover:border-border-strong hover:bg-secondary hover:text-foreground'
              )}
            >
              <ThumbsDown className="h-3 w-3" aria-hidden="true" /> Not relevant
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
