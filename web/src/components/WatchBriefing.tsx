'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { DigestDoc, DigestItem } from '@/lib/api';
import {
  collectBriefEntries,
  itemExcerpt,
  itemSourceLabel,
  itemTitle,
  readingMinutes,
  searchableText,
} from '@/lib/digest';
import { FormattedText } from '@/components/FormattedText';
import { ItemModal } from '@/components/ItemModal';
import { RejectedDocsPanel } from '@/components/RejectedDocsPanel';

type Filter = 'all' | 'unread';

export function WatchBriefing({
  topic,
  digests,
  feedbackMap,
  onFeedback,
}: {
  topic: string;
  digests: DigestDoc[];
  feedbackMap: Record<string, 'useful' | 'not_relevant'>;
  onFeedback: (
    digest: DigestDoc,
    item: DigestItem,
    idx: number,
    rating: 'useful' | 'not_relevant'
  ) => void;
}) {
  const searchId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [readKeys, setReadKeys] = useState<Record<string, boolean>>({});
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [synthOpen, setSynthOpen] = useState(false);

  const entries = useMemo(() => collectBriefEntries(digests), [digests]);
  const positionByKey = useMemo(
    () => new Map(entries.map((entry, idx) => [entry.key, idx])),
    [entries]
  );
  const searchIndex = useMemo(
    () => new Map(entries.map((entry) => [entry.key, searchableText(entry)])),
    [entries]
  );

  const synthDigest = digests.find((digest) => digest.synthesis?.trim());
  const sectionLabel =
    (digests[0]?.section_slug || '').replace(/-/g, ' ') || 'your watch';
  const digestDate = synthDigest
    ? new Date(synthDigest.delivered_at || synthDigest.created_at).toLocaleDateString()
    : null;

  const readCount = entries.filter((entry) => readKeys[entry.key]).length;
  const unreadCount = entries.length - readCount;
  const normalizedQuery = query.trim().toLowerCase();

  const visibleEntries = entries.filter((entry) => {
    if (filter === 'unread' && readKeys[entry.key]) return false;
    if (!normalizedQuery) return true;
    return searchIndex.get(entry.key)?.includes(normalizedQuery) ?? false;
  });

  const nextUnread = entries.find((entry) => !readKeys[entry.key]) ?? null;
  const activeIndex = activeKey != null ? positionByKey.get(activeKey) ?? -1 : -1;
  const activeEntry = activeIndex >= 0 ? entries[activeIndex] : null;

  const openEntry = (entry: (typeof entries)[number]) => {
    setReadKeys((prev) => (prev[entry.key] ? prev : { ...prev, [entry.key]: true }));
    setActiveKey(entry.key);
  };

  const navigate = (delta: -1 | 1) => {
    if (entries.length === 0) return;
    const current = activeIndex >= 0 ? activeIndex : 0;
    const next = (current + delta + entries.length) % entries.length;
    openEntry(entries[next]);
  };

  const activeRating = activeEntry
    ? feedbackMap[`${activeEntry.digest.id}:${activeEntry.itemIndex}`] ||
      (activeEntry.item.id
        ? feedbackMap[`${activeEntry.digest.id}:doc:${activeEntry.item.id}`]
        : undefined)
    : undefined;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (activeKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeKey]);

  const progressPct = entries.length > 0 ? (readCount / entries.length) * 100 : 0;

  return (
    <section className="space-y-5" aria-labelledby={`watch-${searchId}`}>
      <header className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-2">
            <p className="kicker">Your watch</p>
            <h2
              id={`watch-${searchId}`}
              className="max-w-[26ch] font-display text-[1.85rem] font-semibold leading-[1.05] tracking-[-0.03em] text-foreground text-balance sm:text-[2.1rem]"
            >
              {topic}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="tag">
              {entries.length} {entries.length === 1 ? 'item' : 'items'}
            </span>
            <span className="tag capitalize">{sectionLabel}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-[140px] flex-1">
            <div
              className="h-1.5 overflow-hidden rounded-full bg-tint"
              role="progressbar"
              aria-label={`Reading progress for ${topic}`}
              aria-valuemin={0}
              aria-valuemax={entries.length}
              aria-valuenow={readCount}
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
          <span className="font-mono text-[11px] font-semibold tabular-nums text-muted-foreground">
            {readCount}/{entries.length} read
          </span>
          {nextUnread && entries.length > 1 && (
            <button
              type="button"
              onClick={() => openEntry(nextUnread)}
              className="btn btn-outline btn-sm"
            >
              Continue reading
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      {synthDigest?.synthesis && (
        <article className="rounded-3xl bg-tint p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-display text-[15px] font-semibold text-primary">
              The short version
            </p>
            <div className="flex items-center gap-2 text-[12.5px] text-secondary-foreground/75">
              <span className="capitalize">{sectionLabel}</span>
              {digestDate && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{digestDate}</span>
                </>
              )}
            </div>
          </div>
          <div
            id={`synth-${searchId}`}
            className={clsx('relative', !synthOpen && 'max-h-40 overflow-hidden')}
          >
            <FormattedText
              text={synthDigest.synthesis}
              className="mt-2.5 max-w-[68ch] space-y-3 text-[15.5px] leading-[1.65] text-foreground"
            />
            {!synthOpen && (
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-tint to-transparent"
                aria-hidden="true"
              />
            )}
          </div>
          <button
            type="button"
            onClick={() => setSynthOpen((open) => !open)}
            aria-expanded={synthOpen}
            aria-controls={`synth-${searchId}`}
            className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary transition-colors hover:text-secondary-foreground"
          >
            {synthOpen ? 'Collapse the short version' : 'Read the full short version'}
          </button>
        </article>
      )}

      <div className="space-y-4 rounded-3xl border border-border bg-card/60 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <label htmlFor={searchId} className="sr-only">
              Search items in {topic}
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              ref={searchRef}
              id={searchId}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${entries.length} items · press /`}
              className="field !py-2 !pl-9 !pr-8 text-[13px]"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  searchRef.current?.focus();
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-well hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div
            className="flex items-center gap-1 rounded-full border border-border bg-card p-1"
            role="group"
            aria-label="Filter items"
          >
            <button
              type="button"
              aria-pressed={filter === 'all'}
              onClick={() => setFilter('all')}
              className={clsx(
                'rounded-full px-3 py-1 text-[12.5px] font-semibold transition-colors',
                filter === 'all'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-well hover:text-foreground'
              )}
            >
              All {entries.length}
            </button>
            <button
              type="button"
              aria-pressed={filter === 'unread'}
              onClick={() => setFilter('unread')}
              className={clsx(
                'rounded-full px-3 py-1 text-[12.5px] font-semibold transition-colors',
                filter === 'unread'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-well hover:text-foreground'
              )}
            >
              Unread {unreadCount}
            </button>
          </div>

          <span className="ml-auto hidden text-[11.5px] text-muted-foreground sm:inline">
            Open any item to read it in focus
          </span>
        </div>

        {visibleEntries.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border-strong bg-card px-6 py-10 text-center">
            <p className="font-display text-[16px] font-semibold text-foreground">
              {filter === 'unread' && !normalizedQuery
                ? "You're all caught up."
                : 'No items match that search.'}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-[13.5px] leading-relaxed text-muted-foreground">
              {filter === 'unread' && !normalizedQuery
                ? 'Every item in this watch has been opened.'
                : 'Try a different keyword, or clear the filter to see the full list again.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setFilter('all');
              }}
              className="btn btn-outline btn-sm mt-4"
            >
              Show all {entries.length} items
            </button>
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2" aria-label={`Items in ${topic}`}>
            {visibleEntries.map((entry) => {
              const position = positionByKey.get(entry.key) ?? 0;
              const isRead = Boolean(readKeys[entry.key]);
              const title = itemTitle(entry.item, entry.itemIndex);
              const sourceLabel = itemSourceLabel(entry.item, entry.digest.section_slug);
              const excerpt = itemExcerpt(entry.item);
              const verification = entry.item.verification;
              const allGood =
                verification != null &&
                verification.total_claims > 0 &&
                verification.verified_count === verification.total_claims;
              const partial =
                verification != null &&
                verification.verified_count > 0 &&
                verification.verified_count < verification.total_claims;

              return (
                <li key={entry.key} className="h-full">
                  <button
                    type="button"
                    onClick={() => openEntry(entry)}
                    aria-label={`Item ${position + 1} of ${entries.length}: ${title}$.{
                      isRead ? ' Already read.' : ''
                    } Open brief.`}
                    className={clsx(
                      'group flex h-full w-full flex-col gap-2.5 rounded-2xl border p-4 text-left transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                      isRead
                        ? 'border-border bg-well/60 hover:border-border-strong'
                        : 'border-border bg-card hover:-translate-y-0.5 hover:border-border-strong hover:shadow-[0_18px_40px_-28px_rgba(19,37,33,0.45)]'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tabular-nums text-muted-foreground">
                        {isRead ? (
                          <Check className="h-3 w-3 text-primary" aria-hidden="true" />
                        ) : (
                          <span
                            className="h-1.5 w-1.5 rounded-full bg-mark shadow-[0_0_0_1px_rgba(19,37,33,0.14)]"
                            aria-hidden="true"
                          />
                        )}
                        {String(position + 1).padStart(2, '0')}
                      </span>
                      <span className="flex items-center gap-2">
                        {verification && (
                          <span
                            title={
                              verification.total_claims > 0
                                ? `${verification.verified_count} of ${verification.total_claims} claims matched to the source`
                                : 'Not checked against a source yet'
                            }
                            className={clsx(
                              'proof-chip !px-2 !py-0.5 !text-[10.5px] tabular-nums',
                              allGood ? '' : partial ? 'proof-chip-partial' : 'proof-chip-warn'
                            )}
                          >
                            {allGood || partial ? (
                              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                            )}
                            {verification.total_claims > 0
                              ? `${verification.verified_count}/${verification.total_claims}`
                              : 'unchecked'}
                          </span>
                        )}
                        <ArrowUpRight
                          className="h-4 w-4 text-muted-foreground transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary"
                          aria-hidden="true"
                        />
                      </span>
                    </div>

                    <h3 className="font-display text-[1.08rem] font-semibold leading-[1.28] tracking-[-0.015em] text-foreground text-pretty">
                      {title}
                    </h3>

                    {excerpt && (
                      <p className="line-clamp-2 text-[13px] leading-[1.6] text-muted-foreground">
                        {excerpt}
                      </p>
                    )}

                    <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-1.5 text-[11.5px] text-muted-foreground">
                      <span className="tag px-2 py-0.5 text-[10.5px] uppercase tracking-wide">
                        {sourceLabel}
                      </span>
                      <span>{readingMinutes(entry)} min read</span>
                      {isRead && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-primary">Read</span>
                        </>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {digests.map((digest) => (
        <RejectedDocsPanel
          key={digest.id}
          docs={digest.rejected_docs}
          digestId={digest.id}
          watchTopic={digest.watch_topic}
          sectionSlug={digest.section_slug}
        />
      ))}

      <ItemModal
        entry={activeEntry}
        position={activeIndex >= 0 ? activeIndex + 1 : 0}
        total={entries.length}
        onClose={() => setActiveKey(null)}
        onNavigate={navigate}
        chosenRating={activeRating}
        onFeedback={
          activeEntry
            ? (rating) =>
                onFeedback(activeEntry.digest, activeEntry.item, activeEntry.itemIndex, rating)
            : undefined
        }
      />
    </section>
  );
}
