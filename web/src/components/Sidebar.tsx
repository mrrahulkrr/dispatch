'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Inbox,
  Clock,
  Search,
  Archive,
  CheckSquare,
  Globe,
  Gauge,
  BarChart3,
  Wand2,
  Menu,
  X,
} from 'lucide-react';
import clsx from 'clsx';
import { useRegion } from '@/lib/region-context';

const briefingNav = [
  { name: 'My Feed', href: '/', icon: Inbox },
  { name: 'Research Station', href: '/research', icon: Search },
  { name: 'Review Queue', href: '/queue', icon: CheckSquare, showBadge: true },
  { name: 'My Watches', href: '/watches', icon: Clock },
  { name: 'Archive', href: '/archive', icon: Archive },
];

const opsNav = [
  { name: 'Watch Studio', href: '/studio', icon: Wand2 },
  { name: 'Eval & Drift', href: '/evals', icon: Gauge },
  { name: 'Telemetry', href: '/analytics', icon: BarChart3 },
];

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { region, setRegion, regions, health, pendingCount } = useRegion();
  const isHealthy = health?.status === 'ok';

  const renderLink = (item: {
    name: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    showBadge?: boolean;
  }) => {
    const isActive = pathname === item.href;
    return (
      <Link
        key={item.name}
        href={item.href}
        onClick={onNavigate}
        aria-current={isActive ? 'page' : undefined}
        className={clsx(
          'group relative flex items-center justify-between gap-2 py-2 pl-4 pr-1 text-[13px] transition-colors',
          isActive ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
        )}
      >
        {isActive && (
          <span
            aria-hidden="true"
            className="absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 bg-primary"
          />
        )}
        <span className="flex items-center gap-2.5 min-w-0">
          <item.icon
            className={clsx(
              'w-[15px] h-[15px] shrink-0 transition-colors',
              isActive ? 'text-primary' : 'text-muted-foreground/70 group-hover:text-foreground'
            )}
          />
          <span className="truncate">{item.name}</span>
        </span>
        {item.showBadge && pendingCount > 0 && (
          <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded-[2px] border border-primary/50 text-primary tabular-nums">
            {pendingCount}
          </span>
        )}
      </Link>
    );
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-5 pt-6 pb-5 border-b border-border">
        <Link href="/" onClick={onNavigate} className="inline-block">
          <span className="font-serif text-[30px] leading-none tracking-tight text-foreground">
            Dispatch<span className="text-primary">.</span>
          </span>
        </Link>
        <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
          Verified Intelligence Desk
        </p>
      </div>

      <div className="px-5 py-5 border-b border-border">
        <label
          htmlFor="jurisdiction-select"
          className="mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground"
        >
          <Globe className="w-3 h-3" aria-hidden="true" /> Jurisdiction
        </label>
        <select
          id="jurisdiction-select"
          value={region}
          onChange={(e) => setRegion(e.target.value)}
          className="field py-2 text-[13px]"
        >
          {regions.map((r) => (
            <option key={r.code} value={r.code}>
              {r.flag} {r.name}
            </option>
          ))}
        </select>
      </div>

      <nav aria-label="Sections" className="flex-1 overflow-y-auto px-5 py-6 space-y-7">
        <div>
          <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground/70">
            Briefing
          </p>
          <div className="space-y-0.5 border-l border-border">{briefingNav.map(renderLink)}</div>
        </div>

        <div>
          <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground/70">
            Operations
          </p>
          <div className="space-y-0.5 border-l border-border">{opsNav.map(renderLink)}</div>
        </div>
      </nav>

      <div className="mx-5 border-t border-border py-4 space-y-2">
        <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
          <span
            aria-hidden="true"
            className={clsx(
              'h-1.5 w-1.5 rounded-full shrink-0',
              isHealthy ? 'bg-success' : health ? 'bg-primary' : 'bg-destructive'
            )}
          />
          <span className="truncate">
            {isHealthy
              ? `Connected · ${health?.sections_loaded ?? 0} agents`
              : health
              ? 'Degraded · check DB'
              : 'Backend offline'}
          </span>
        </div>
        {health && health.email_configured === false && (
          <p className="font-mono text-[10px] leading-relaxed text-muted-foreground/80">
            Email unconfigured — use{' '}
            <Link href="/watches" onClick={onNavigate} className="text-primary hover:underline">
              Slack/Webhooks
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}

export function Sidebar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { region, pendingCount } = useRegion();

  return (
    <>
      <aside className="hidden lg:flex w-[264px] border-r border-border bg-sidebar h-screen flex-col shrink-0">
        <SidebarBody />
      </aside>

      <div className="lg:hidden fixed top-0 inset-x-0 z-40 h-14 border-b border-border bg-sidebar px-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Open navigation"
            onClick={() => setMobileOpen(true)}
            className="p-2 -ml-2 rounded-[2px] text-muted-foreground hover:text-foreground hover:bg-secondary"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-serif text-xl leading-none tracking-tight text-foreground">
            Dispatch<span className="text-primary">.</span>
          </span>
          <span className="tag ml-1">{region}</span>
        </div>
        {pendingCount > 0 && (
          <Link href="/queue" className="tag tag-primary">
            {pendingCount} to review
          </Link>
        )}
      </div>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <button
            type="button"
            aria-label="Close navigation"
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-sidebar border-r border-border h-full z-10">
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setMobileOpen(false)}
              className="absolute top-3 right-3 p-1.5 rounded-[2px] text-muted-foreground hover:text-foreground hover:bg-secondary"
            >
              <X className="w-4 h-4" />
            </button>
            <SidebarBody onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
