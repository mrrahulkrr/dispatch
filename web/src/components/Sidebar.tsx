'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Home,
  Clock3,
  Search,
  Archive,
  CheckCircle2,
  Globe,
  Gauge,
  BarChart3,
  FlaskConical,
  MailCheck,
  Menu,
  X,
} from 'lucide-react';
import clsx from 'clsx';
import { useRegion } from '@/lib/region-context';

const deskNav = [
  { name: 'Today', href: '/', icon: Home },
  { name: 'Your watches', href: '/watches', icon: Clock3 },
  { name: 'Needs your OK', href: '/queue', icon: CheckCircle2, showBadge: true },
  { name: 'Past briefs', href: '/archive', icon: Archive },
];

const exploreNav = [
  { name: 'Ask the desk', href: '/research', icon: Search },
  { name: 'Watch studio', href: '/studio', icon: FlaskConical },
];

const behindNav = [
  { name: 'Quality checks', href: '/evals', icon: Gauge },
  { name: 'Usage & costs', href: '/analytics', icon: BarChart3 },
];

type NavItem = { name: string; href: string; icon: React.ComponentType<{ className?: string }>; showBadge?: boolean };

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { region, setRegion, regions, health, pendingCount } = useRegion();
  const isHealthy = health?.status === 'ok';

  const renderLink = (item: NavItem) => {
    const isActive = pathname === item.href;
    return (
      <Link
        key={item.name}
        href={item.href}
        onClick={onNavigate}
        aria-current={isActive ? 'page' : undefined}
        className={clsx(
          'group flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-[14px] transition-colors',
          isActive
            ? 'bg-primary font-semibold text-primary-foreground shadow-sm'
            : 'text-muted-foreground hover:bg-tint hover:text-secondary-foreground'
        )}
      >
        <span className="flex min-w-0 items-center gap-3">
          <item.icon className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
          <span className="truncate">{item.name}</span>
        </span>
        {item.showBadge && pendingCount > 0 && (
          <span
            className={clsx(
              'rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums',
              isActive ? 'bg-primary-foreground text-primary' : 'bg-mark text-mark-foreground'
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
      <div className="px-5 pb-4 pt-6">
        <Link href="/" onClick={onNavigate} className="inline-flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
            <MailCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="font-display text-[27px] font-semibold leading-none tracking-[-0.035em] text-foreground">
            Dispatch
          </span>
        </Link>
        <p className="mt-3 text-[13px] leading-snug text-muted-foreground">
          Your verified morning brief.
        </p>
      </div>

      <div className="px-4 pb-4">
        <div className="rounded-2xl border border-sidebar-border bg-well p-3">
          <label
            htmlFor="jurisdiction-select"
            className="mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold text-muted-foreground"
          >
            <Globe className="h-3.5 w-3.5" aria-hidden="true" /> Edition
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
      </div>

      <nav aria-label="Sections" className="flex-1 space-y-6 overflow-y-auto px-3 py-2">
        <div>
          <p className="mb-1.5 px-3 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/80">
            Your desk
          </p>
          <div className="space-y-1">{deskNav.map(renderLink)}</div>
        </div>

        <div>
          <p className="mb-1.5 px-3 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/80">
            Explore
          </p>
          <div className="space-y-1">{exploreNav.map(renderLink)}</div>
        </div>

        <div>
          <p className="mb-1.5 px-3 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/80">
            Behind the scenes
          </p>
          <div className="space-y-1">{behindNav.map(renderLink)}</div>
        </div>
      </nav>

      <div className="space-y-2 px-4 py-4">
        <div className="flex items-center gap-2.5 rounded-2xl border border-sidebar-border bg-well px-3 py-2.5 text-[12.5px] leading-snug text-muted-foreground">
          <span
            aria-hidden="true"
            className={clsx(
              'h-2 w-2 shrink-0 rounded-full',
              isHealthy ? 'bg-primary' : health ? 'bg-mark' : 'bg-destructive'
            )}
          />
          <span className="truncate">
            {isHealthy
              ? `${health?.sections_loaded ?? 0} sources connected`
              : health
                ? 'Running in safe mode'
                : 'Preview mode — engine offline'}
          </span>
        </div>
        {health && health.email_configured === false && (
          <p className="px-1 text-[12.5px] leading-relaxed text-muted-foreground">
            Email isn&apos;t set up yet — briefs can go to{' '}
            <Link
              href="/watches"
              onClick={onNavigate}
              className="font-semibold text-primary underline-offset-2 hover:underline"
            >
              Slack or a webhook
            </Link>{' '}
            instead.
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
      <aside className="hidden h-screen w-[272px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar lg:flex">
        <SidebarBody />
      </aside>

      <div className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b border-sidebar-border bg-card px-4 lg:hidden">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Open navigation"
            onClick={() => setMobileOpen(true)}
            className="-ml-2 rounded-xl p-2 text-muted-foreground hover:bg-tint hover:text-secondary-foreground"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-display text-[22px] font-semibold leading-none tracking-[-0.035em] text-foreground">
            Dispatch
          </span>
          <span className="ml-1 rounded-full bg-well px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
            {region}
          </span>
        </div>
        {pendingCount > 0 && (
          <Link
            href="/queue"
            className="rounded-full bg-mark px-2.5 py-1 text-[11.5px] font-bold text-mark-foreground"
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
            className="fixed inset-0 bg-foreground/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 h-full w-72 max-w-[85vw] border-r border-sidebar-border bg-sidebar">
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-xl p-1.5 text-muted-foreground hover:bg-tint hover:text-foreground"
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
