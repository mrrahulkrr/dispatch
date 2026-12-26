'use client';

import Link from 'next/link';
import { BellPlus, MailCheck, ScanSearch, Search, X } from 'lucide-react';

const STEPS = [
  {
    icon: BellPlus,
    title: 'Tell us what to follow',
    detail:
      'Pick a topic — like “AI enforcement” or “chip export rules” — and how often you want to hear about it.',
  },
  {
    icon: ScanSearch,
    title: 'We read and check the sources',
    detail:
      'Dispatch scans official documents, drops the noise, and matches every sentence to the exact words in the source.',
  },
  {
    icon: MailCheck,
    title: 'You get a short brief',
    detail:
      'A two-minute read in your feed or inbox. Tap any item to see the quote behind it.',
  },
];

const SOURCES = [
  'Congress',
  'Federal Register',
  'SEC EDGAR',
  'Regulations.gov',
  'arXiv',
  'UK · EU · Canada · India',
];

export function HeroOnboarding({
  hasDigests,
  forceOpen,
  onDismiss,
}: {
  hasDigests: boolean;
  forceOpen: boolean;
  onDismiss: () => void;
}) {
  if (hasDigests && !forceOpen) return null;

  return (
    <section className="panel dx-rise overflow-hidden">
      <div className="p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <p className="kicker">New here? Start with this</p>
          {hasDigests && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Close guide"
              className="btn btn-ghost btn-sm -mr-2 -mt-2"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <h2 className="mt-4 max-w-2xl font-display text-[2rem] font-semibold leading-[1.04] tracking-[-0.035em] text-foreground text-balance sm:text-[2.5rem]">
          Official paperwork, explained in <span className="mark">two minutes</span>.
        </h2>
        <p className="mt-4 max-w-2xl text-[15.5px] leading-relaxed text-muted-foreground text-pretty">
          Dispatch reads official sources all day — Congress, the Federal Register, SEC EDGAR,
          Regulations.gov, arXiv and more — and writes you a short brief. Every sentence is matched
          word-for-word to the original document, so you can check it yourself in one click.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link href="/studio" className="btn btn-primary">
            <BellPlus className="h-4 w-4" aria-hidden="true" />
            Create your first watch
          </Link>
          <Link href="/research" className="btn btn-outline">
            <Search className="h-4 w-4" aria-hidden="true" />
            Try it right now
          </Link>
        </div>
      </div>

      <ol className="grid gap-3 border-t border-border bg-well/60 p-4 sm:grid-cols-3 sm:p-5">
        {STEPS.map((step, idx) => (
          <li
            key={step.title}
            className="dx-rise rounded-2xl border border-border bg-card p-4"
            style={{ animationDelay: `${120 + idx * 90}ms` }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-tint text-primary">
                <step.icon className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-well text-[11.5px] font-bold text-primary">
                {idx + 1}
              </span>
            </div>
            <p className="mt-3 font-display text-[18px] font-semibold leading-tight tracking-[-0.02em] text-foreground">
              {step.title}
            </p>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
              {step.detail}
            </p>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-2 border-t border-border px-5 py-4 text-[12.5px] text-muted-foreground">
        <span className="mr-1 font-semibold text-foreground">Watching for you</span>
        {SOURCES.map((source) => (
          <span key={source} className="rounded-full bg-well px-2.5 py-1">
            {source}
          </span>
        ))}
      </div>
    </section>
  );
}
