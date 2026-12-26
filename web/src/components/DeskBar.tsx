'use client';

import Link from 'next/link';
import { useRegion } from '@/lib/region-context';

const DATELINE_FORMAT: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
};

export function DeskBar() {
  const { region, regions, pendingCount } = useRegion();
  const regionMeta = regions.find((r) => r.code === region);

  return (
    <header className="hidden h-10 shrink-0 items-center justify-between gap-4 border-b border-border bg-card px-10 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground lg:flex">
      <div className="flex items-center gap-3">
        <span className="text-foreground">{regionMeta?.name ?? region} edition</span>
        <span aria-hidden="true">·</span>
        <span className="tabular-nums" suppressHydrationWarning>
          {new Date().toLocaleDateString('en-US', DATELINE_FORMAT)}
        </span>
      </div>
      <div className="flex items-center gap-4">
        {pendingCount > 0 && (
          <Link
            href="/queue"
            className="border-b border-primary pb-0.5 text-primary transition-colors hover:bg-mark hover:text-mark-foreground"
          >
            {pendingCount} {pendingCount === 1 ? 'draft' : 'drafts'} awaiting review
          </Link>
        )}
        <span>Claim-level verification active</span>
      </div>
    </header>
  );
}
