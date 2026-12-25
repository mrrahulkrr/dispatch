'use client';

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
    <div className="flex items-center gap-2">
      <span
        className={`text-[11px] font-medium inline-flex items-center gap-1 px-2 py-0.5 rounded-full border ${
          allGood
            ? 'bg-green-500/10 text-green-400 border-green-500/30'
            : partial
            ? 'bg-yellow-500/10 text-yellow-300 border-yellow-500/30'
            : 'bg-zinc-500/10 text-zinc-400 border-zinc-500/30'
        }`}
      >
        {allGood ? <ShieldCheck className="w-3 h-3" /> : <ShieldAlert className="w-3 h-3" />}
        {v.verified_count}/{v.total_claims} Claims Verified
      </span>
      {onInspect && (
        <button
          type="button"
          onClick={onInspect}
          className="text-[11px] inline-flex items-center gap-1 text-primary hover:underline"
        >
          <FileSearch className="w-3 h-3" /> Inspect Evidence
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
  if (!item) return null;

  const verification = item.verification;
  const rawText = snapshot?.raw_text || '';

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-xl bg-[#0e1117] border-l border-border h-full flex flex-col shadow-2xl">
        <div className="p-5 border-b border-border flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-primary font-semibold mb-1">
              Claim-Level Grounding Inspector
            </p>
            <h2 className="text-base font-bold text-foreground">
              {item.title || snapshot?.title || 'Source Evidence'}
            </h2>
            {item.source_url && (
              <a
                href={item.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-primary hover:underline inline-flex items-center gap-1 mt-1"
              >
                <ExternalLink className="w-3 h-3" /> Open Original Document
              </a>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md hover:bg-secondary/60 text-muted-foreground hover:text-foreground"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Extracted Claims ({verification?.verified_count ?? 0}/{verification?.total_claims ?? 0} Verified)
              </h3>
              {verification && (
                <span className="text-xs text-muted-foreground">
                  Grounding Score: {Math.round(verification.ground_score * 100)}%
                </span>
              )}
            </div>

            {verification?.claims?.length ? (
              verification.claims.map((c, idx) => (
                <div
                  key={idx}
                  className={`p-3.5 rounded-lg border space-y-2 ${
                    c.verified
                      ? 'bg-green-500/5 border-green-500/25'
                      : 'bg-yellow-500/5 border-yellow-500/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                        c.verified
                          ? 'bg-green-500/15 text-green-400'
                          : 'bg-yellow-500/15 text-yellow-300'
                      }`}
                    >
                      {c.verified ? `Verified (${c.match_type})` : `Unverified (${c.match_type})`}
                    </span>
                    {c.char_start != null && c.char_end != null && (
                      <span className="text-[11px] font-mono text-muted-foreground">
                        chars {c.char_start}–{c.char_end}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-foreground">{c.claim}</p>
                  {c.exact_quote && (
                    <blockquote className="text-xs text-muted-foreground border-l-2 border-primary/50 pl-3 italic">
                      &ldquo;{c.exact_quote}&rdquo;
                    </blockquote>
                  )}
                </div>
              ))
            ) : (
              <p className="text-xs text-muted-foreground">
                No structured claim citations recorded for this item.
              </p>
            )}
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Captured Source Snapshot
            </h3>
            {rawText ? (
              <div className="p-3.5 rounded-lg bg-black/50 border border-border text-xs font-mono text-foreground/85 whitespace-pre-wrap leading-relaxed max-h-80 overflow-y-auto">
                {(() => {
                  const firstMatch = verification?.claims?.find(
                    (c) => c.verified && c.char_start != null && c.char_end != null && c.char_end! <= rawText.length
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
                      <mark className="bg-green-500/30 text-green-200 px-0.5 rounded">{highlight}</mark>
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
          </div>
        </div>
      </div>
    </div>
  );
}
