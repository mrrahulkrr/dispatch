'use client';

import { ServerOff } from 'lucide-react';
import { API_BASE_URL } from '@/lib/api';
import { useRegion } from '@/lib/region-context';

export function BackendStatusBanner() {
  const { health, healthChecked } = useRegion();

  if (!healthChecked || health) return null;

  return (
    <div
      role="status"
      className="mb-7 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-border bg-card px-4 py-3 text-[13.5px] leading-relaxed text-foreground"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rust-tint text-destructive">
        <ServerOff className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className="max-w-2xl">
        <strong className="font-semibold">Preview mode.</strong> The live engine isn&apos;t
        connected right now, so you&apos;re seeing Dispatch&apos;s welcome screens instead of fresh
        briefs.
      </span>
      <details className="ml-auto text-muted-foreground">
        <summary className="cursor-pointer list-none rounded-full px-2.5 py-1 text-[12.5px] font-semibold hover:bg-well hover:text-foreground">
          Technical details
        </summary>
        <p className="mt-1.5 max-w-xl font-mono text-[11.5px]">
          Waiting for the hosted engine via {API_BASE_URL} · the Render service may be waking
          up, so this retries automatically.
        </p>
      </details>
    </div>
  );
}
