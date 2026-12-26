'use client';

import { useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { ArrowRight, X } from 'lucide-react';

const STAGES = [
  {
    label: 'Ingest',
    detail:
      '16 resilient connectors behind 3-failure circuit breakers, with TTL caching and SHA-256 deduplication.',
  },
  {
    label: 'Filter & ground',
    detail:
      'Embeddings and LLM relevance scoring paired with deterministic quote offsets against raw source text.',
  },
  {
    label: 'Review & deliver',
    detail:
      'Human-in-the-loop pause queue or scheduled autonomous delivery to feed, email, Slack, and webhooks.',
  },
];

export function HeroOnboarding({
  region,
  hasDigests,
  forceOpen,
  onDismiss,
}: {
  region: string;
  hasDigests: boolean;
  forceOpen: boolean;
  onDismiss: () => void;
}) {
  const [showTour, setShowTour] = useState(false);

  if (hasDigests && !forceOpen) return null;

  return (
    <section className="panel overflow-hidden">
      <div className="px-6 pt-6 sm:px-9 sm:pt-8">
        <div className="flex items-start justify-between gap-4">
          <p className="kicker">Desk memo · {region}</p>
          {hasDigests && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Close overview"
              className="btn btn-ghost btn-sm -mr-2 -mt-1"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <h2 className="mt-5 max-w-3xl font-serif text-[2.1rem] font-semibold leading-[1.02] tracking-[-0.025em] text-foreground text-balance sm:text-[3rem]">
          Turn noisy global filings into <span className="mark">verified</span> briefings.
        </h2>
        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-muted-foreground text-pretty">
          Dispatch monitors Congress, Regulations.gov, the Federal Register, SEC EDGAR, arXiv, and
          UK, EU, Canada, and India sources — filtering noise, verifying every claim against
          verbatim source text, and delivering concise impact notes.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link href="/research" className="btn btn-primary">
            Run live briefing <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link href="/studio" className="btn btn-outline">
            Open Watch Studio
          </Link>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 border-t border-border-strong md:grid-cols-3">
        {STAGES.map((stage, idx) => (
          <div
            key={stage.label}
            className={clsx(
              'px-6 py-5 sm:px-9',
              idx > 0 && 'border-t border-border md:border-l md:border-t-0'
            )}
          >
            <p className="font-mono text-[11px] font-semibold tracking-[0.18em] text-primary">
              {String(idx + 1).padStart(2, '0')}
            </p>
            <p className="mt-1.5 font-serif text-xl leading-tight tracking-tight text-foreground">
              {stage.label}
            </p>
            <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
              {stage.detail}
            </p>
          </div>
        ))}
      </div>

      <div className="border-t border-border px-6 py-4 sm:px-9">
        <button
          type="button"
          onClick={() => setShowTour(!showTour)}
          aria-expanded={showTour}
          className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground transition-colors hover:text-primary"
        >
          {showTour ? '— Hide evaluator tour' : '+ Interviewer / evaluator tour (4 steps)'}
        </button>

        {showTour && (
          <ol className="mt-4 list-decimal space-y-1.5 pl-5 text-[13px] leading-relaxed text-muted-foreground">
            <li>
              <Link href="/research" className="text-primary hover:underline underline-offset-2">
                Research Station
              </Link>
              : click a suggested topic chip, stream the 7-node LangGraph run, and click{' '}
              <strong className="font-semibold text-foreground">Inspect Evidence</strong> to see
              exact quote offsets.
            </li>
            <li>
              <Link href="/queue" className="text-primary hover:underline underline-offset-2">
                Review Queue
              </Link>
              : edit or approve a paused LangGraph checkpoint before publication.
            </li>
            <li>
              <Link href="/evals" className="text-primary hover:underline underline-offset-2">
                Eval &amp; Drift
              </Link>
              : check golden-set F1, live feedback precision, and false-negative promotion.
            </li>
            <li>
              <Link href="/analytics" className="text-primary hover:underline underline-offset-2">
                Telemetry
              </Link>
              : inspect token unit economics, P95 node latencies, and MCP circuit breakers.
            </li>
          </ol>
        )}
      </div>
    </section>
  );
}
