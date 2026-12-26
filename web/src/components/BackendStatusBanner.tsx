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
      className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-1 border border-destructive/50 bg-destructive/[0.06] px-4 py-2.5 font-mono text-[11px] tracking-wide text-destructive"
    >
      <ServerOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="font-semibold uppercase tracking-[0.12em]">
        Backend unreachable at <span className="normal-case">{API_BASE_URL}</span>
      </span>
      <span className="text-foreground/75">
        Showing empty states until it is running.{' '}
        <code>uvicorn backend.api.main:app --port 8000</code>
      </span>
    </div>
  );
}
