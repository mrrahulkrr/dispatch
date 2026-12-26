'use client';

import Link from 'next/link';
import { ArrowRight, CalendarDays, ShieldCheck } from 'lucide-react';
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
    <header className="hidden h-14 shrink-0 items-center justify-between gap-4 border-b border-border bg-card px-8 text-[13px] text-muted-foreground lg:flex">
      <div className="flex items-center gap-2">
        <CalendarDays className="h-4 w-4" aria-hidden="true" />
        <span className="tabular-nums" suppressHydrationWarning>
          {new Date().toLocaleDateString('en-US', DATELINE_FORMAT)}
        </span>
        <span aria-hidden="true">·</span>
        <span className="font-semibold text-foreground">{regionMeta?.name ?? region} edition</span>
      </div>
      <div className="flex items-center gap-4">
        {pendingCount > 0 && (
          <Link
            href="/queue"
            className="inline-flex items-center gap-1.5 rounded-full bg-mark px-3 py-1.5 text-[12.5px] font-bold text-mark-foreground transition-opacity hover:opacity-90"
          >
            {pendingCount} {pendingCount === 1 ? 'draft' : 'drafts'} waiting for your OK
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        )}
        <span className="hidden items-center gap-1.5 xl:inline-flex">
          <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
          Every claim checked against its source
        </span>
      </div>
    </header>
  );
}
