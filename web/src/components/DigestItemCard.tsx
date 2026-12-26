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
    <article className="panel space-y-4 p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-border-strong hover:shadow-[0_18px_40px_-28px_rgba(19,37,33,0.45)] sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        {item.source && (
          <span className="tag uppercase tracking-wide">{item.source.replace(/_/g, ' ')}</span>
        )}
        <VerifiedBadge item={item} onInspect={onInspect} />
      </div>

      {item.title && (
        <h3 className="max-w-[58ch] font-display text-[1.35rem] font-semibold leading-[1.2] tracking-[-0.02em] text-foreground text-balance">
          {item.title}
        </h3>
      )}

      <FormattedText
        text={item.summary}
        className="max-w-[68ch] space-y-2 text-[14.5px] leading-[1.7] text-foreground/85"
      />

      {item.impact_note && (
        <div className="rounded-2xl bg-well p-4">
          <p className="kicker mb-1.5">Why it matters</p>
          <FormattedText
            text={item.impact_note}
            className="max-w-[68ch] space-y-2 text-[14.5px] leading-[1.7] text-foreground"
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <a
          href={item.source_url || '#'}
          target="_blank"
          rel="noopener noreferrer"
          className="link-quiet"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Read the source document
        </a>

        {onFeedback && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[12.5px] text-muted-foreground">Was this useful?</span>
            <button
              type="button"
              onClick={() => onFeedback('useful')}
              aria-pressed={chosenRating === 'useful'}
              className={clsx(
                'btn btn-sm border',
                chosenRating === 'useful'
                  ? 'border-transparent bg-primary text-primary-foreground'
                  : 'border-border text-muted-foreground hover:bg-well hover:text-foreground'
              )}
            >
              <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" /> Yes
            </button>
            <button
              type="button"
              onClick={() => onFeedback('not_relevant')}
              aria-pressed={chosenRating === 'not_relevant'}
              className={clsx(
                'btn btn-sm border',
                chosenRating === 'not_relevant'
                  ? 'border-transparent bg-rust-tint text-destructive'
                  : 'border-border text-muted-foreground hover:bg-well hover:text-foreground'
              )}
            >
              <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" /> No
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
