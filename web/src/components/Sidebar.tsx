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
  { index: '01', name: 'My Feed', href: '/', icon: Inbox },
  { index: '02', name: 'Research Station', href: '/research', icon: Search },
  { index: '03', name: 'Review Queue', href: '/queue', icon: CheckSquare, showBadge: true },
  { index: '04', name: 'My Watches', href: '/watches', icon: Clock },
  { index: '05', name: 'Archive', href: '/archive', icon: Archive },
];

const opsNav = [
  { index: '06', name: 'Watch Studio', href: '/studio', icon: Wand2 },
  { index: '07', name: 'Eval & Drift', href: '/evals', icon: Gauge },
  { index: '08', name: 'Telemetry', href: '/analytics', icon: BarChart3 },
];

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { region, setRegion, regions, health, pendingCount } = useRegion();
  const isHealthy = health?.status === 'ok';

  const renderLink = (item: {
    index: string;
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
          'group flex items-center justify-between gap-2 rounded-[2px] px-2.5 py-2 text-[13px] transition-colors',
          isActive
            ? 'bg-sidebar-primary font-medium text-sidebar-primary-foreground'
            : 'text-sidebar-foreground/65 hover:bg-sidebar-accent hover:text-sidebar-foreground'
        )}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className={clsx(
              'font-mono text-[9.5px] tabular-nums tracking-wider transition-colors',
              isActive
                ? 'text-sidebar-primary-foreground/55'
                : 'text-sidebar-foreground/35 group-hover:text-sidebar-foreground/60'
            )}
          >
            {item.index}
          </span>
          <item.icon className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />
          <span className="truncate">{item.name}</span>
        </span>
        {item.showBadge && pendingCount > 0 && (
          <span
            className={clsx(
              'rounded-[2px] px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums',
              isActive
                ? 'bg-sidebar-primary-foreground text-sidebar-primary'
                : 'border border-sidebar-primary/50 text-sidebar-primary'
            )}
          >
            {pendingCount}
          </span>
        )}
      </Link>
    );
  };

  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-5 pt-6">
        <Link href="/" onClick={onNavigate} className="inline-block">
          <span className="font-serif text-[34px] font-semibold leading-none tracking-[-0.02em] text-sidebar-foreground">
            Dispatch<span className="text-sidebar-primary">.</span>
          </span>
        </Link>
        <div className="mt-3 flex items-center gap-2">
          <span aria-hidden="true" className="h-[3px] w-5 shrink-0 bg-sidebar-primary" />
          <p className="whitespace-nowrap font-mono text-[9px] uppercase tracking-[0.18em] text-sidebar-foreground/55">
            Verified intelligence desk
          </p>
        </div>
      </div>

      <div className="border-y border-sidebar-border px-5 py-4">
        <label
          htmlFor="jurisdiction-select"
          className="mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-sidebar-foreground/55"
        >
          <Globe className="h-3 w-3" aria-hidden="true" /> Edition
        </label>
        <select
          id="jurisdiction-select"
          value={region}
          onChange={(e) => setRegion(e.target.value)}
          className="field-dark"
        >
          {regions.map((r) => (
            <option key={r.code} value={r.code}>
              {r.flag} {r.name}
            </option>
          ))}
        </select>
      </div>

      <nav aria-label="Sections" className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        <div>
          <p className="mb-2 px-2.5 font-mono text-[9.5px] uppercase tracking-[0.22em] text-sidebar-foreground/40">
            Briefing
          </p>
          <div className="space-y-0.5">{briefingNav.map(renderLink)}</div>
        </div>

        <div>
          <p className="mb-2 px-2.5 font-mono text-[9.5px] uppercase tracking-[0.22em] text-sidebar-foreground/40">
            Operations
          </p>
          <div className="space-y-0.5">{opsNav.map(renderLink)}</div>
        </div>
      </nav>

      <div className="space-y-2 border-t border-sidebar-border px-5 py-4">
        <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-sidebar-foreground/60">
          <span
            aria-hidden="true"
            className={clsx(
              'h-1.5 w-1.5 shrink-0 rounded-full',
              isHealthy ? 'bg-sidebar-primary' : health ? 'bg-sidebar-foreground/50' : 'bg-danger-bright'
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
          <p className="font-mono text-[10px] leading-relaxed text-sidebar-foreground/50">
            Email unconfigured — use{' '}
            <Link
              href="/watches"
              onClick={onNavigate}
              className="text-sidebar-primary underline-offset-2 hover:underline"
            >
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
      <aside className="hidden h-screen w-[268px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar lg:flex">
        <SidebarBody />
      </aside>

      <div className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b border-sidebar-border bg-sidebar px-4 lg:hidden">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Open navigation"
            onClick={() => setMobileOpen(true)}
            className="-ml-2 rounded-[2px] p-2 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-serif text-[22px] font-semibold leading-none tracking-[-0.02em] text-sidebar-foreground">
            Dispatch<span className="text-sidebar-primary">.</span>
          </span>
          <span className="ml-1 rounded-[2px] border border-sidebar-border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-sidebar-foreground/70">
            {region}
          </span>
        </div>
        {pendingCount > 0 && (
          <Link
            href="/queue"
            className="rounded-[2px] bg-sidebar-primary px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-sidebar-primary-foreground"
          >
            {pendingCount} to review
          </Link>
        )}
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            className="fixed inset-0 bg-foreground/60"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 h-full w-72 max-w-[85vw] border-r border-sidebar-border bg-sidebar">
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-[2px] p-1.5 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
            >
              <X className="h-4 w-4" />
            </button>
            <SidebarBody onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
