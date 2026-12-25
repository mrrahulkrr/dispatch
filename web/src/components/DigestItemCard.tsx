'use client';

import { ExternalLink, ThumbsDown, ThumbsUp } from 'lucide-react';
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
    <article className="glass-panel rounded-xl p-5 hover:border-primary/35 transition-colors space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {item.source && (
            <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-secondary text-muted-foreground">
              {item.source.replace(/_/g, ' ')}
            </span>
          )}
          <VerifiedBadge item={item} onInspect={onInspect} />
        </div>
      </div>

      {item.title && (
        <h3 className="text-base font-semibold text-foreground leading-snug prose-measure">
          {item.title}
        </h3>
      )}

      <FormattedText text={item.summary} />

      {item.impact_note && (
        <div className="bg-primary/8 border border-primary/20 border-l-2 border-l-primary rounded-lg p-3.5">
          <p className="text-[11px] font-bold text-primary mb-1 uppercase tracking-wider">
            Why This Matters
          </p>
          <FormattedText
            text={item.impact_note}
            className="text-sm text-foreground/90 leading-relaxed prose-measure"
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border/60">
        <a
          href={item.source_url || '#'}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs inline-flex items-center gap-1.5 text-primary hover:underline"
        >
          <ExternalLink className="w-3.5 h-3.5" /> View Primary Source
        </a>

        {onFeedback && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onFeedback('useful')}
              className={`text-xs inline-flex items-center gap-1 px-2.5 py-1 rounded-md border transition-colors ${
                chosenRating === 'useful'
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-border text-muted-foreground hover:text-foreground hover:border-border/80'
              }`}
            >
              <ThumbsUp className="w-3 h-3" /> Useful
            </button>
            <button
              type="button"
              onClick={() => onFeedback('not_relevant')}
              className={`text-xs inline-flex items-center gap-1 px-2.5 py-1 rounded-md border transition-colors ${
                chosenRating === 'not_relevant'
                  ? 'border-red-500/40 bg-red-500/15 text-red-300'
                  : 'border-border text-muted-foreground hover:text-foreground hover:border-border/80'
              }`}
            >
              <ThumbsDown className="w-3 h-3" /> Not Relevant
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
