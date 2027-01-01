'use client';

import { useEffect } from 'react';
import clsx from 'clsx';
import { ShieldCheck, ShieldAlert, X, ExternalLink, FileSearch } from 'lucide-react';
import type { DigestItem, SourceSnapshot } from '@/lib/api';

export function VerifiedBadge({
  item,
  onInspect,
}: {
  item: DigestItem;
  onInspect?: () => void;
}) {
  const v = item.verification;
  if (!v) return null;

  const allGood = v.total_claims > 0 && v.verified_count === v.total_claims;
  const partial = v.verified_count > 0 && v.verified_count < v.total_claims;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span
        title="Each sentence in this item was matched word-for-word to the original document."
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
        {v.total_claims > 0 ? `${v.verified_count}/${v.total_claims} claims checked` : 'Not checked yet'}
      </span>
      {onInspect && (
        <button
          type="button"
          onClick={onInspect}
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] font-semibold text-primary transition-colors hover:bg-tint hover:text-secondary-foreground"
        >
          <FileSearch className="h-3.5 w-3.5" aria-hidden="true" /> See the proof
        </button>
      )}
    </div>
  );
}

export function EvidenceDrawer({
  item,
  snapshot,
  onClose,
}: {
  item: DigestItem | null;
  snapshot?: SourceSnapshot | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  const verification = item.verification;
  const rawText = snapshot?.raw_text || '';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-foreground/40"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="The proof: what the brief says and what the source says"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-xl flex-col border-l border-border bg-card shadow-[-24px_0_60px_-30px_rgba(19,37,33,0.5)] sm:rounded-l-3xl"
      >
        <header className="border-b border-border px-6 pb-5 pt-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 space-y-2">
              <p className="kicker">The proof</p>
              <h2 className="font-display text-[26px] font-semibold leading-[1.12] tracking-[-0.025em] text-foreground text-balance">
                {item.title || snapshot?.title || 'Source evidence'}
              </h2>
              {item.source_url && (
                <a
                  href={item.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary underline-offset-2 hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Open the original
                  document
                </a>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close the proof panel"
              className="btn btn-ghost btn-sm -mr-2 -mt-1"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="flex-1 space-y-8 overflow-y-auto px-6 py-6">
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-[16px] font-semibold text-foreground">
                What the brief says, and what the source says
              </h3>
              {verification && (
                <span className="tag tag-primary tabular-nums">
                  {Math.round(verification.ground_score * 100)}% matched
                </span>
              )}
            </div>

            {verification?.claims?.length ? (
              <div className="space-y-3">
                {verification.claims.map((c, idx) => (
                  <div key={idx} className="space-y-2.5 rounded-2xl border border-border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={clsx(
                          'proof-chip tabular-nums',
                          c.verified ? '' : 'proof-chip-warn'
                        )}
                      >
                        {c.verified ? 'Found in the source' : 'Not found in the source'}
                      </span>
                      {c.char_start != null && c.char_end != null && (
                        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                          characters {c.char_start}–{c.char_end}
                        </span>
                      )}
                    </div>
                    <p className="text-[14px] leading-relaxed text-foreground">{c.claim}</p>
                    {c.exact_quote && (
                      <figure className="rounded-xl bg-well px-3.5 py-3">
                        <figcaption className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                          Exact words from the document
                        </figcaption>
                        <blockquote className="mt-1.5 text-[14px] leading-relaxed text-foreground">
                          &ldquo;{c.exact_quote}&rdquo;
                        </blockquote>
                      </figure>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[13.5px] text-muted-foreground">
                No claim-by-claim quotes were recorded for this item.
              </p>
            )}
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-[16px] font-semibold text-foreground">
                The original document
              </h3>
              {rawText && (
                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                  {rawText.length.toLocaleString()} characters
                </span>
              )}
            </div>
            {rawText ? (
              <div className="max-h-96 overflow-y-auto whitespace-pre-wrap rounded-2xl border border-border bg-well p-4 text-[13px] leading-[1.8] text-foreground/85">
                {(() => {
                  const firstMatch = verification?.claims?.find(
                    (c) =>
                      c.verified &&
                      c.char_start != null &&
                      c.char_end != null &&
                      c.char_end! <= rawText.length
                  );
                  if (!firstMatch || firstMatch.char_start == null || firstMatch.char_end == null) {
                    return rawText;
                  }
                  const before = rawText.slice(0, firstMatch.char_start);
                  const highlight = rawText.slice(firstMatch.char_start, firstMatch.char_end);
                  const after = rawText.slice(firstMatch.char_end);
                  return (
                    <>
                      {before}
                      <mark className="verified-mark">{highlight}</mark>
                      {after}
                    </>
                  );
                })()}
              </div>
            ) : (
              <p className="text-[13.5px] text-muted-foreground">
                The original document wasn&apos;t saved for this run.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
