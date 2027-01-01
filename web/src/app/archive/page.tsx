'use client';

import { useState, useEffect } from 'react';
import {
  fetchFeed,
  fetchSections,
  fetchRunState,
  Section,
  DigestDoc,
  DigestItem,
  SourceSnapshot,
} from '@/lib/api';
import { useRegion } from '@/lib/region-context';
import { DigestItemCard } from '@/components/DigestItemCard';
import { EvidenceDrawer } from '@/components/EvidenceDrawer';
import { FormattedText } from '@/components/FormattedText';
import { PageHeader } from '@/components/PageHeader';
import { RejectedDocsPanel } from '@/components/RejectedDocsPanel';
import { Search, Loader2, Calendar, FileText, ChevronDown, ChevronUp } from 'lucide-react';

export default function Archive() {
  const { region } = useRegion();
  const [digests, setDigests] = useState<DigestDoc[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [selectedAgent, setSelectedAgent] = useState('All');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [rawStates, setRawStates] = useState<Record<string, unknown>>({});
  const [inspected, setInspected] = useState<{
    item: DigestItem;
    snapshot?: SourceSnapshot | null;
  } | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([fetchFeed(region), fetchSections(region)]).then(([dData, sData]) => {
      if (!active) return;
      setDigests(dData || []);
      setSections(sData || []);
      setSelectedAgent('All');
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [region]);

  const handleLoadRawState = async (d: DigestDoc) => {
    const stateData = await fetchRunState(d.section_slug, d.thread_id);
    setRawStates((prev) => ({ ...prev, [d.id]: stateData }));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="animate-spin w-8 h-8 text-primary" aria-hidden="true" />
      </div>
    );
  }

  const filteredDigests = digests.filter((d) => {
    const q = search.toLowerCase();
    const matchesSearch =
      d.watch_topic.toLowerCase().includes(q) ||
      (d.synthesis || '').toLowerCase().includes(q) ||
      d.digest_draft?.some(
        (item) =>
          item.summary.toLowerCase().includes(q) || item.impact_note.toLowerCase().includes(q)
      );
    const matchesAgent = selectedAgent === 'All' || d.section_slug === selectedAgent;
    return matchesSearch && matchesAgent;
  });

  return (
    <div className="mx-auto max-w-4xl pb-24">
      <PageHeader
        kicker={`Past briefs · ${region}`}
        title="Past briefs"
        description="Every brief Dispatch has delivered to you. Search it, or open one to read it again with its proof."
      />

      <div className="panel mb-6 flex flex-col gap-3 rounded-2xl p-3.5 md:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <label htmlFor="archive-search" className="sr-only">
            Search your past briefs
          </label>
          <input
            id="archive-search"
            type="text"
            placeholder="Search your briefs..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="field pl-10"
          />
        </div>
        <div className="w-full md:w-64">
          <label htmlFor="archive-agent" className="sr-only">
            Filter by desk
          </label>
          <select
            id="archive-agent"
            value={selectedAgent}
            onChange={(e) => setSelectedAgent(e.target.value)}
            className="field"
          >
            <option value="All">All desks</option>
            {sections.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="mb-4 text-[13px] text-muted-foreground tabular-nums">
        {filteredDigests.length} {filteredDigests.length === 1 ? 'brief' : 'briefs'}
      </p>

      {filteredDigests.length === 0 ? (
        <div className="panel flex flex-col items-center gap-3 rounded-3xl px-6 py-14 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-tint text-primary">
            <FileText className="h-6 w-6" aria-hidden="true" />
          </span>
          <p className="font-display text-[1.5rem] font-semibold leading-tight tracking-[-0.025em] text-foreground">
            No briefs match that search
          </p>
          <p className="max-w-sm text-[14.5px] leading-relaxed text-muted-foreground">
            Try a different word, or clear the desk filter to see everything.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredDigests.map((d) => {
            const isExpanded = expandedId === d.id;
            return (
              <article
                key={d.id}
                className="panel overflow-hidden transition-all duration-200 hover:border-border-strong"
              >
                <div className="space-y-3 p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 space-y-2">
                      <h3 className="font-display text-[1.5rem] font-semibold leading-[1.12] tracking-[-0.025em] text-foreground text-balance">
                        {d.watch_topic}
                      </h3>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="tag">
                          <Calendar className="w-3 h-3" aria-hidden="true" />
                          {new Date(d.delivered_at || d.created_at).toLocaleDateString()}
                        </span>
                        <span className="tag capitalize">{d.section_slug.replace(/-/g, ' ')}</span>
                        <span className="tag capitalize">{d.approval_status}</span>
                      </div>
                    </div>
                    <span className="tag tag-primary shrink-0 tabular-nums">
                      {d.digest_draft?.length || 0}{' '}
                      {(d.digest_draft?.length || 0) === 1 ? 'item' : 'items'}
                    </span>
                  </div>

                  {d.synthesis && (
                    <div
                      className={
                        isExpanded
                          ? ''
                          : 'line-clamp-2 text-[14.5px] leading-relaxed text-muted-foreground'
                      }
                    >
                      {isExpanded ? (
                        <FormattedText
                          text={d.synthesis}
                          className="max-w-[68ch] space-y-3 text-[16px] leading-[1.65] text-foreground"
                        />
                      ) : (
                        d.synthesis
                          .replace(/\*\*/g, '')
                          .replace(/^[-*]\s+/gm, '')
                          .replace(/\s+/g, ' ')
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : d.id)}
                    aria-expanded={isExpanded}
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 -ml-2.5 text-[13px] font-semibold text-primary transition-colors hover:bg-tint"
                  >
                    {isExpanded ? (
                      <>
                        Close the brief{' '}
                        <ChevronUp className="w-4 h-4" aria-hidden="true" />
                      </>
                    ) : (
                      <>
                        Read the full brief{' '}
                        <ChevronDown className="w-4 h-4" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>

                {isExpanded && (
                  <div className="space-y-5 border-t border-border bg-well/70 p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-muted-foreground">
                      <span>
                        Run{' '}
                        <span className="font-mono text-[11.5px] text-foreground/80">
                          {d.thread_id}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleLoadRawState(d)}
                        className="font-semibold text-primary underline-offset-2 hover:underline"
                      >
                        View run details
                      </button>
                    </div>

                    {Boolean(rawStates[d.id]) && (
                      <pre className="max-h-64 overflow-x-auto rounded-2xl border border-border bg-card p-3.5 font-mono text-[11.5px] leading-relaxed text-foreground/80">
                        {JSON.stringify(rawStates[d.id], null, 2)}
                      </pre>
                    )}

                    {(d.digest_draft || []).map((item, idx) => {
                      const snap = item.id ? d.source_snapshots?.[item.id] : null;
                      return (
                        <DigestItemCard
                          key={idx}
                          item={item}
                          onInspect={() => setInspected({ item, snapshot: snap })}
                        />
                      );
                    })}

                    <RejectedDocsPanel
                      docs={d.rejected_docs}
                      digestId={d.id}
                      watchTopic={d.watch_topic}
                      sectionSlug={d.section_slug}
                    />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <EvidenceDrawer
        item={inspected?.item || null}
        snapshot={inspected?.snapshot}
        onClose={() => setInspected(null)}
      />
    </div>
  );
}
