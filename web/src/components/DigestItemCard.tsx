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
    <article className="panel p-5 sm:p-6 space-y-4 transition-colors hover:border-border-strong">
      <div className="flex flex-wrap items-center gap-2">
        {item.source && <span className="tag">{item.source.replace(/_/g, ' ')}</span>}
        <VerifiedBadge item={item} onInspect={onInspect} />
      </div>

      {item.title && (
        <h3 className="max-w-[60ch] font-serif text-xl leading-snug tracking-tight text-foreground text-balance">
          {item.title}
        </h3>
      )}

      <FormattedText
        text={item.summary}
        className="max-w-[68ch] space-y-2 text-sm leading-relaxed text-foreground/85"
      />

      {item.impact_note && (
        <div className="border-t border-border-strong pt-4">
          <p className="kicker mb-2">Why it matters</p>
          <FormattedText
            text={item.impact_note}
            className="max-w-[68ch] space-y-2 text-sm leading-relaxed text-foreground/90"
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
          <ExternalLink className="w-3 h-3" /> Primary source
        </a>

        {onFeedback && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onFeedback('useful')}
              aria-pressed={chosenRating === 'useful'}
              className={clsx(
                'btn btn-sm border',
                chosenRating === 'useful'
                  ? 'border-success/60 bg-success/10 text-success'
                  : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'
              )}
            >
              <ThumbsUp className="w-3 h-3" /> Useful
            </button>
            <button
              type="button"
              onClick={() => onFeedback('not_relevant')}
              aria-pressed={chosenRating === 'not_relevant'}
              className={clsx(
                'btn btn-sm border',
                chosenRating === 'not_relevant'
                  ? 'border-destructive/60 bg-destructive/10 text-destructive'
                  : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'
              )}
            >
              <ThumbsDown className="w-3 h-3" /> Not relevant
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
