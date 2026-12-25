'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Compass,
  Cpu,
  FileSearch,
  ShieldCheck,
  Wand2,
  X,
} from 'lucide-react';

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
    <section className="glass-panel rounded-2xl p-6 sm:p-7 border border-primary/25 space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider px-2.5 py-1 rounded-full bg-primary/15 text-primary border border-primary/30">
            <ShieldCheck className="w-3.5 h-3.5" /> Multi-Region Intelligence • {region}
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
            Turn noisy global filings into verified briefings.
          </h2>
          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed prose-measure">
            Dispatch monitors Congress, Regulations.gov, Federal Register, SEC EDGAR, arXiv, and UK/EU/Canada/India sources — filtering noise, verifying every claim against verbatim source text, and delivering concise impact notes.
          </p>
        </div>

        {hasDigests && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close overview"
            className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary/60"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-xl bg-background/50 border border-border/70 space-y-1">
          <p className="text-xs font-semibold text-primary flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5" /> 1. Ingest via MCP
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            16 resilient connectors with 3-failure circuit breakers, TTL caching, and SHA-256 deduplication.
          </p>
        </div>
        <div className="p-3.5 rounded-xl bg-background/50 border border-border/70 space-y-1">
          <p className="text-xs font-semibold text-primary flex items-center gap-1.5">
            <FileSearch className="w-3.5 h-3.5" /> 2. Filter &amp; Ground Claims
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Embeddings + LLM relevance scoring paired with deterministic quote offsets against raw source text.
          </p>
        </div>
        <div className="p-3.5 rounded-xl bg-background/50 border border-border/70 space-y-1">
          <p className="text-xs font-semibold text-primary flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5" /> 3. Review &amp; Deliver
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Human-in-the-loop pause queue or scheduled autonomous delivery to Feed, Email, Slack, and Webhooks.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/research"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors"
          >
            Run Live Briefing <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/studio"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border bg-secondary/40 text-foreground text-sm font-medium hover:border-primary/40 transition-colors"
          >
            <Wand2 className="w-4 h-4 text-primary" /> Open Watch Studio
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setShowTour(!showTour)}
          className="text-xs text-primary hover:underline font-medium"
        >
          {showTour ? 'Hide Evaluator Tour' : 'Interviewer / Evaluator Tour (4 steps) →'}
        </button>
      </div>

      {showTour && (
        <div className="p-4 rounded-xl bg-background/70 border border-border/80 space-y-2 text-xs text-muted-foreground">
          <p className="font-semibold text-foreground">60-Second Architecture Walkthrough:</p>
          <ol className="list-decimal pl-5 space-y-1">
            <li>
              <Link href="/research" className="text-primary hover:underline">Research Station</Link>: Click a suggested topic chip, stream the 7-node LangGraph run, and click <strong>Inspect Evidence</strong> to see exact quote offsets.
            </li>
            <li>
              <Link href="/queue" className="text-primary hover:underline">Review Queue</Link>: Edit or approve a paused LangGraph checkpoint before publication.
            </li>
            <li>
              <Link href="/evals" className="text-primary hover:underline">Eval &amp; Drift</Link>: Check golden-set F1, live feedback precision, and false-negative promotion.
            </li>
            <li>
              <Link href="/analytics" className="text-primary hover:underline">Telemetry</Link>: Inspect token unit economics, P95 node latencies, and MCP circuit breakers.
            </li>
          </ol>
        </div>
      )}
    </section>
  );
}
