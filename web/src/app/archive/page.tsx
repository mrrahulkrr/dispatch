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
    <div className="max-w-4xl pb-20">
      <PageHeader
        kicker={`Archive · ${region}`}
        title="The archive"
        description="Searchable history of every delivered digest and its verified evidence."
      />

      <div className="panel mb-6 flex flex-col gap-3 p-4 md:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <label htmlFor="archive-search" className="sr-only">
            Search across all digests
          </label>
          <input
            id="archive-search"
            type="text"
            placeholder="Search across all digests..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="field pl-9"
          />
        </div>
        <div className="w-full md:w-64">
          <label htmlFor="archive-agent" className="sr-only">
            Filter by agent
          </label>
          <select
            id="archive-agent"
            value={selectedAgent}
            onChange={(e) => setSelectedAgent(e.target.value)}
            className="field"
          >
            <option value="All">All agents</option>
            {sections.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="mb-4 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground tabular-nums">
        Showing {filteredDigests.length} results
      </p>

      {filteredDigests.length === 0 ? (
        <div className="panel flex flex-col items-center gap-3 px-6 py-16 text-center">
          <span className="flex h-12 w-12 items-center justify-center border border-border-strong text-muted-foreground">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="text-sm text-muted-foreground">
            No digests found matching your criteria.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {filteredDigests.map((d) => {
            const isExpanded = expandedId === d.id;
            return (
              <article
                key={d.id}
                className="panel overflow-hidden transition-colors hover:border-border-strong"
              >
                <div className="space-y-3 p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 space-y-2">
                      <h3 className="font-serif text-[1.6rem] font-semibold leading-[1.1] tracking-[-0.015em] text-foreground text-balance">
                        {d.watch_topic}
                      </h3>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="tag">
                          <Calendar className="w-3 h-3" aria-hidden="true" />
                          {new Date(d.delivered_at || d.created_at).toLocaleDateString()}
                        </span>
                        <span className="tag">{d.section_slug}</span>
                        <span className="tag">{d.approval_status}</span>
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
                          : 'line-clamp-2 text-sm leading-relaxed text-muted-foreground'
                      }
                    >
                      {isExpanded ? (
                        <FormattedText
                          text={d.synthesis}
                          className="drop-cap max-w-[68ch] space-y-3 font-serif text-[19px] leading-[1.6] text-foreground"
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
                    className="-mx-1 inline-flex items-center gap-1.5 rounded-[2px] px-1 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-foreground decoration-primary decoration-2 underline-offset-4 transition-colors hover:bg-mark hover:text-mark-foreground hover:underline"
                  >
                    {isExpanded ? (
                      <>
                        Hide full digest{' '}
                        <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                      </>
                    ) : (
                      <>
                        View full digest{' '}
                        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>

                {isExpanded && (
                  <div className="space-y-5 border-t-2 border-foreground bg-ink-well/60 p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-muted-foreground">
                      <span>
                        Thread ID <span className="text-foreground/80">{d.thread_id}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleLoadRawState(d)}
                        className="text-primary underline-offset-2 hover:underline"
                      >
                        Inspect checkpoint state
                      </button>
                    </div>

                    {Boolean(rawStates[d.id]) && (
                      <pre className="max-h-64 overflow-x-auto rounded-[2px] border border-border bg-card p-3 font-mono text-[11px] leading-relaxed text-foreground/80">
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
