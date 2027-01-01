'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileSearch,
  ShieldAlert,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import type { VerifiedClaim } from '@/lib/api';
import {
  itemSourceLabel,
  itemSummaryBody,
  itemTitle,
  readingMinutes,
  type BriefEntry,
} from '@/lib/digest';
import { FormattedText } from '@/components/FormattedText';

function HighlightedSource({ rawText, claims }: { rawText: string; claims: VerifiedClaim[] }) {
  const first = claims.find(
    (c) => c.verified && c.char_start != null && c.char_end != null && c.char_end <= rawText.length
  );
  if (!first || first.char_start == null || first.char_end == null) {
    return <>{rawText}</>;
  }
  return (
    <>
      {rawText.slice(0, first.char_start)}
      <mark className="verified-mark">{rawText.slice(first.char_start, first.char_end)}</mark>
      {rawText.slice(first.char_end)}
    </>
  );
}

function ProofBlock({ entry }: { entry: BriefEntry }) {
  const { item, snapshot } = entry;
  const verification = item.verification;
  const claims = verification?.claims ?? [];
  const rawText = snapshot?.raw_text || '';

  if (!verification && !rawText) return null;

  return (
    <details className="group rounded-2xl border border-border bg-well/70 p-4 open:pb-5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl text-[13.5px] font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        <span className="inline-flex flex-wrap items-center gap-2">
          <FileSearch className="h-4 w-4 text-primary" aria-hidden="true" />
          The proof
          {verification && (
            <span className="tag tag-primary tabular-nums">
              {Math.round(verification.ground_score * 100)}% matched
            </span>
          )}
        </span>
        <span className="text-[12px] text-muted-foreground group-open:hidden">Show</span>
        <span className="hidden text-[12px] text-muted-foreground group-open:inline">Hide</span>
      </summary>

      {claims.length > 0 ? (
        <div className="mt-4 space-y-3">
          {claims.map((claim, idx) => (
            <div key={idx} className="space-y-2 rounded-xl border border-border bg-card p-3.5">
              <span
                className={clsx('proof-chip tabular-nums', claim.verified ? '' : 'proof-chip-warn')}
              >
                {claim.verified ? 'Found in the source' : 'Not found in the source'}
              </span>
              <p className="text-[13.5px] leading-relaxed text-foreground">{claim.claim}</p>
              {claim.exact_quote && (
                <figure className="rounded-lg bg-well px-3 py-2.5">
                  <figcaption className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                    Exact words from the document
                  </figcaption>
                  <blockquote className="mt-1 text-[13.5px] leading-relaxed text-foreground">
                    &ldquo;{claim.exact_quote}&rdquo;
                  </blockquote>
                </figure>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-4 text-[13px] text-muted-foreground">
          No claim-by-claim quotes were recorded for this item.
        </p>
      )}

      {rawText && (
        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
              The original document
            </p>
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
              {rawText.length.toLocaleString()} characters
            </span>
          </div>
          <div className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl border border-border bg-card p-3.5 text-[12.5px] leading-[1.8] text-foreground/85">
            <HighlightedSource rawText={rawText} claims={claims} />
          </div>
        </div>
      )}
    </details>
  );
}

export function ItemModal({
  entry,
  position,
  total,
  onClose,
  onNavigate,
  chosenRating,
  onFeedback,
}: {
  entry: BriefEntry | null;
  position: number;
  total: number;
  onClose: () => void;
  onNavigate: (delta: -1 | 1) => void;
  chosenRating?: 'useful' | 'not_relevant';
  onFeedback?: (rating: 'useful' | 'not_relevant') => void;
}) {
  const isOpen = entry !== null;
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
      previous?.focus?.();
    };
  }, [isOpen]);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [entry?.key]);

  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      const target = e.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (typing) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        onNavigate(1);
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onNavigate(-1);
        return;
      }

      if (e.key === 'Tab') {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const focusables = Array.from(
          dialog.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input, select, textarea, summary, [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.getClientRects().length > 0);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, onNavigate]);

  if (!entry) return null;

  const { item, digest } = entry;
  const title = itemTitle(item, entry.itemIndex);
  const summaryBody = itemSummaryBody(item);
  const sourceLabel = itemSourceLabel(item, digest.section_slug);
  const minutes = readingMinutes(entry);
  const verification = item.verification;
  const allGood =
    verification != null &&
    verification.total_claims > 0 &&
    verification.verified_count === verification.total_claims;
  const partial =
    verification != null &&
    verification.verified_count > 0 &&
    verification.verified_count < verification.total_claims;

  const content: ReactNode = (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/45 p-0 sm:items-center sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-border bg-card shadow-[0_40px_90px_-40px_rgba(19,37,33,0.6)] sm:max-h-[86vh] sm:rounded-3xl"
      >
        <header className="border-b border-border px-6 pb-5 pt-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="tag tag-primary font-mono tabular-nums">
                {String(position).padStart(2, '0')} / {String(total).padStart(2, '0')}
              </span>
              <span className="tag capitalize">{sourceLabel}</span>
              <span className="text-[12px] text-muted-foreground">{minutes} min read</span>
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="Close brief"
              className="btn btn-ghost btn-sm -mr-2"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <h2
            id={titleId}
            className="mt-3.5 max-w-[36ch] font-display text-[1.65rem] font-semibold leading-[1.12] tracking-[-0.025em] text-foreground text-balance sm:text-[2rem]"
          >
            {title}
          </h2>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            {verification && (
              <span
                className={clsx(
                  'proof-chip tabular-nums',
                  allGood ? '' : partial ? 'proof-chip-partial' : 'proof-chip-warn'
                )}
              >
                {allGood || partial ? (
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {verification.total_claims > 0
                  ? `${verification.verified_count}/${verification.total_claims} claims checked`
                  : 'Not checked yet'}
              </span>
            )}
            {item.source_url && (
              <a
                href={item.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="link-quiet"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Open the original
                document
              </a>
            )}
          </div>
        </header>

        <div
          ref={bodyRef}
          className="flex-1 space-y-7 overflow-y-auto overscroll-contain px-6 py-6"
        >
          {summaryBody && (
            <section aria-label="Summary">
              <FormattedText
                text={summaryBody}
                className="max-w-[68ch] space-y-2.5 text-[15px] leading-[1.7] text-foreground/90"
              />
            </section>
          )}

          {item.impact_note && (
            <section aria-label="Why it matters" className="rounded-2xl bg-well p-4 sm:p-5">
              <p className="kicker mb-2">Why it matters</p>
              <FormattedText
                text={item.impact_note}
                className="max-w-[68ch] space-y-2.5 text-[15px] leading-[1.7] text-foreground"
              />
            </section>
          )}

          <ProofBlock entry={entry} />
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-card px-6 py-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {onFeedback ? (
              <>
                <span className="mr-1 text-[12px] text-muted-foreground">Was this useful?</span>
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
              </>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1 text-[11px] text-muted-foreground lg:inline-flex">
              <kbd className="rounded border border-border bg-well px-1.5 py-0.5 font-mono text-[10px]">
                ←
              </kbd>
              <kbd className="rounded border border-border bg-well px-1.5 py-0.5 font-mono text-[10px]">
                →
              </kbd>
              to browse
            </span>
            <button
              type="button"
              onClick={() => onNavigate(-1)}
              disabled={total <= 1}
              aria-label="Previous item"
              className="btn btn-outline btn-sm"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Previous
            </button>
            <button
              type="button"
              onClick={() => onNavigate(1)}
              disabled={total <= 1}
              aria-label="Next item"
              className="btn btn-primary btn-sm"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </footer>
      </div>
    </div>
  );

  return createPortal(content, document.body);
}
