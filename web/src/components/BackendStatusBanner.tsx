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
      className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200"
    >
      <ServerOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="font-semibold">
        FastAPI backend unreachable at <span className="font-mono">{API_BASE_URL}</span>
      </span>
      <span className="text-amber-200/80">
        Showing empty states until it is running.{' '}
        <code className="font-mono">uvicorn backend.api.main:app --port 8000</code>
      </span>
    </div>
  );
}
