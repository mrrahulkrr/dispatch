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
        className={clsx(
          'flex items-center justify-between gap-2 px-3 py-2 rounded-lg transition-all duration-150 text-sm',
          isActive
            ? 'bg-primary/15 text-primary border border-primary/30 font-semibold'
            : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground font-medium'
        )}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <item.icon className={clsx('w-4 h-4 shrink-0', isActive && 'text-primary')} />
          <span className="truncate">{item.name}</span>
        </span>
        {item.showBadge && pendingCount > 0 && (
          <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground">
            {pendingCount}
          </span>
        )}
      </Link>
    );
  };

  return (
    <div className="flex flex-col h-full p-4">
      <div className="mb-5 px-2">
        <Link href="/" onClick={onNavigate} className="inline-flex items-center gap-2">
          <span className="text-xl font-bold tracking-tight text-foreground">
            DISPATCH
          </span>
          <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-primary/15 text-primary border border-primary/30">
            AI
          </span>
        </Link>
        <p className="text-[11px] text-muted-foreground mt-1 tracking-wider uppercase">
          Verified Intelligence
        </p>
      </div>

      <div className="mb-5 px-1">
        <label className="text-[11px] uppercase tracking-wider text-muted-foreground flex items-center gap-1.5 mb-1.5 px-1">
          <Globe className="w-3 h-3" /> Jurisdiction
        </label>
        <select
          value={region}
          onChange={(e) => setRegion(e.target.value)}
          className="w-full bg-background border border-border rounded-lg px-2.5 py-2 text-sm text-foreground focus:outline-none focus:border-primary/60"
        >
          {regions.map((r) => (
            <option key={r.code} value={r.code} className="bg-background text-foreground">
              {r.flag} {r.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto">
        <div>
          <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/80">
            Intelligence
          </p>
          <nav className="space-y-1">{briefingNav.map(renderLink)}</nav>
        </div>

        <div>
          <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/80">
            Architecture &amp; Ops
          </p>
          <nav className="space-y-1">{opsNav.map(renderLink)}</nav>
        </div>
      </div>

      <div className="mt-auto border-t border-border pt-3 space-y-1.5">
        <div className="px-2 py-1 text-xs text-muted-foreground flex items-center gap-2">
          <div
            className={clsx(
              'w-2 h-2 rounded-full shrink-0',
              isHealthy
                ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]'
                : health
                ? 'bg-amber-400'
                : 'bg-red-500'
            )}
          />
          <span className="truncate">
            {isHealthy
              ? `Connected (${health?.sections_loaded ?? 0} agents)`
              : health
              ? 'Degraded (check DB)'
              : 'Backend offline'}
          </span>
        </div>
        {health && health.email_configured === false && (
          <p className="px-2 text-[11px] text-muted-foreground/80">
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
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:flex w-64 border-r border-border bg-[#0b1120]/95 h-screen flex-col shrink-0">
        <SidebarBody />
      </aside>

      {/* Mobile compact header */}
      <div className="lg:hidden fixed top-0 inset-x-0 z-40 h-14 border-b border-border bg-[#0b1120]/95 backdrop-blur px-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Open navigation"
            onClick={() => setMobileOpen(true)}
            className="p-2 -ml-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary/60"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-bold tracking-tight text-foreground">DISPATCH</span>
          <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-secondary text-muted-foreground">
            {region}
          </span>
        </div>
        {pendingCount > 0 && (
          <Link
            href="/queue"
            className="text-xs font-medium px-2.5 py-1 rounded-full bg-primary/15 text-primary border border-primary/30"
          >
            {pendingCount} awaiting review
          </Link>
        )}
      </div>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-[#0b1120] border-r border-border h-full z-10">
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setMobileOpen(false)}
              className="absolute top-3 right-3 p-1.5 rounded-md text-muted-foreground hover:text-foreground"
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
