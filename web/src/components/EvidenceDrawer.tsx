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
    <div className="flex items-center gap-2.5">
      <span
        className={clsx(
          'inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] tabular-nums',
          allGood
            ? 'border-success/50 bg-success/10 text-success'
            : partial
            ? 'border-primary/50 bg-primary/10 text-primary'
            : 'border-border text-muted-foreground'
        )}
      >
        {allGood ? <ShieldCheck className="w-3 h-3" /> : <ShieldAlert className="w-3 h-3" />}
        {v.verified_count}/{v.total_claims} verified
      </span>
      {onInspect && (
        <button
          type="button"
          onClick={onInspect}
          className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] text-primary underline-offset-2 hover:underline"
        >
          <FileSearch className="w-3 h-3" /> Inspect evidence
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
      className="fixed inset-0 z-50 flex justify-end bg-black/60"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Claim-level grounding inspector"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-xl flex-col border-l border-border bg-popover shadow-2xl"
      >
        <header className="border-b border-border px-6 py-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 space-y-1.5">
              <p className="kicker">Claim-level grounding inspector</p>
              <h2 className="font-serif text-xl leading-snug text-foreground text-balance">
                {item.title || snapshot?.title || 'Source evidence'}
              </h2>
              {item.source_url && (
                <a
                  href={item.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.12em] text-primary underline-offset-2 hover:underline"
                >
                  <ExternalLink className="w-3 h-3" /> Open original document
                </a>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close evidence inspector"
              className="btn btn-ghost btn-sm -mr-2 -mt-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-8">
          <section className="space-y-1">
            <div className="flex items-center justify-between gap-3 pb-2">
              <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                Extracted claims · {verification?.verified_count ?? 0}/
                {verification?.total_claims ?? 0} verified
              </h3>
              {verification && (
                <span className="font-mono text-[11px] tabular-nums text-primary">
                  grounding {Math.round(verification.ground_score * 100)}%
                </span>
              )}
            </div>

            {verification?.claims?.length ? (
              <div>
                {verification.claims.map((c, idx) => (
                  <div
                    key={idx}
                    className="space-y-2 border-b border-border py-4 last:border-b-0 last:pb-0"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={clsx(
                          'font-mono text-[10px] font-semibold uppercase tracking-[0.12em]',
                          c.verified ? 'text-success' : 'text-primary'
                        )}
                      >
                        {c.verified ? 'Verified' : 'Unverified'} · {c.match_type}
                      </span>
                      {c.char_start != null && c.char_end != null && (
                        <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                          chars {c.char_start}–{c.char_end}
                        </span>
                      )}
                    </div>
                    <p className="text-sm leading-relaxed text-foreground">{c.claim}</p>
                    {c.exact_quote && (
                      <blockquote className="border-l border-primary/60 pl-3 font-serif text-[15px] italic leading-relaxed text-muted-foreground">
                        &ldquo;{c.exact_quote}&rdquo;
                      </blockquote>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="pt-2 text-xs text-muted-foreground">
                No structured claim citations recorded for this item.
              </p>
            )}
          </section>

          <section className="space-y-2">
            <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
              Captured source snapshot
            </h3>
            {rawText ? (
              <div className="max-h-80 overflow-y-auto rounded-[2px] border border-border bg-ink-well p-4 font-mono text-[11.5px] leading-relaxed text-foreground/80 whitespace-pre-wrap">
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
                      <mark className="bg-success/25 px-0.5 text-success">{highlight}</mark>
                      {after}
                    </>
                  );
                })()}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Source snapshot not stored for this run.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
