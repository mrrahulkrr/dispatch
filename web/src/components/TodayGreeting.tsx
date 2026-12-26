'use client';

import Link from 'next/link';
import { BellPlus, HelpCircle, RefreshCw, Search } from 'lucide-react';

const DATE_FORMAT: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric' };

export function TodayGreeting({
  regionName,
  itemsCount,
  claimsChecked,
  hasDigests,
  guideOpen,
  onToggleGuide,
  onRefresh,
}: {
  regionName: string;
  itemsCount: number;
  claimsChecked: number;
  hasDigests: boolean;
  guideOpen: boolean;
  onToggleGuide: () => void;
  onRefresh: () => void;
}) {
  return (
    <header className="dx-rise space-y-5">
      <p className="kicker" suppressHydrationWarning>
        Today · {new Date().toLocaleDateString('en-US', DATE_FORMAT)} · {regionName} edition
      </p>

      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl space-y-3">
          <h1 className="font-display text-[2.5rem] font-semibold leading-[0.98] tracking-[-0.035em] text-foreground text-balance sm:text-[3.1rem]">
            {hasDigests ? 'Good to see you.' : 'Welcome to Dispatch.'}
          </h1>
          <p className="text-[15.5px] leading-relaxed text-muted-foreground text-pretty">
            {hasDigests ? (
              <>
                Your brief is ready: {itemsCount} {itemsCount === 1 ? 'item' : 'items'} from your{' '}
                {regionName} watches, with{' '}
                <strong className="font-semibold text-foreground">
                  {claimsChecked} {claimsChecked === 1 ? 'claim' : 'claims'} checked
                </strong>{' '}
                against the original documents.
              </>
            ) : (
              <>
                A two-minute brief built from official sources — with the exact quote behind every
                claim. Here&apos;s how it works.
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 md:justify-end">
          <Link href="/studio" className="btn btn-primary">
            <BellPlus className="h-4 w-4" aria-hidden="true" />
            {hasDigests ? 'Add a watch' : 'Create your first watch'}
          </Link>
          <Link href="/research" className="btn btn-outline">
            <Search className="h-4 w-4" aria-hidden="true" />
            Ask the desk
          </Link>
          {hasDigests && (
            <button
              type="button"
              onClick={onToggleGuide}
              aria-expanded={guideOpen}
              className="btn btn-ghost"
            >
              <HelpCircle className="h-4 w-4" aria-hidden="true" />
              {guideOpen ? 'Hide guide' : 'How it works'}
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            className="btn btn-ghost"
            aria-label="Refresh today's brief"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>
    </header>
  );
}
