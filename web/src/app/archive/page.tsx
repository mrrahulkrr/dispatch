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
        <Loader2 className="animate-spin w-8 h-8 text-primary" />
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
    <div className="max-w-5xl mx-auto pb-20">
      <header className="mb-10">
        <h1 className="text-3xl font-bold glow-text mb-2">📚 Archive ({region})</h1>
        <p className="text-muted-foreground">Searchable history of every delivered digest and verified evidence.</p>
      </header>

      <div className="glass-panel p-6 rounded-xl border border-border/50 mb-10 flex flex-col md:flex-row gap-4">
        <div className="flex-1 relative">
          <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search across all digests..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-background/50 border border-border rounded-md pl-10 pr-4 py-2 text-foreground focus:outline-none focus:border-primary/50"
          />
        </div>
        <div className="w-full md:w-64">
          <select
            value={selectedAgent}
            onChange={(e) => setSelectedAgent(e.target.value)}
            className="w-full bg-background/50 border border-border rounded-md px-3 py-2 text-foreground focus:outline-none focus:border-primary/50"
          >
            <option value="All" className="bg-background">
              All Agents
            </option>
            {sections.map((s) => (
              <option key={s.slug} value={s.slug} className="bg-background">
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="text-sm text-muted-foreground mb-4 font-medium">
        Showing {filteredDigests.length} results
      </div>

      {filteredDigests.length === 0 ? (
        <div className="glass-panel p-12 text-center rounded-xl border border-dashed border-border/50">
          <FileText className="w-12 h-12 mx-auto mb-4 opacity-20 text-muted-foreground" />
          <p className="text-muted-foreground">No digests found matching your criteria.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredDigests.map((d) => {
            const isExpanded = expandedId === d.id;
            return (
              <div
                key={d.id}
                className="glass-panel p-6 rounded-xl border border-border hover:border-primary/30 transition-colors"
              >
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="text-lg font-bold text-foreground">{d.watch_topic}</h3>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />{' '}
                        {new Date(d.delivered_at || d.created_at).toLocaleString()}
                      </span>
                      <span>•</span>
                      <span className="bg-secondary/50 px-2 py-0.5 rounded">{d.section_slug}</span>
                      <span className="bg-secondary/50 px-2 py-0.5 rounded uppercase">{d.approval_status}</span>
                    </div>
                  </div>
                  <div className="text-xs bg-primary/10 text-primary px-3 py-1 rounded-full font-medium">
                    {d.digest_draft?.length || 0} items
                  </div>
                </div>

                {d.synthesis && (
                  <div className={`text-sm text-muted-foreground mb-4 ${isExpanded ? '' : 'line-clamp-2'}`}>
                    {isExpanded ? <FormattedText text={d.synthesis} /> : d.synthesis}
                  </div>
                )}

                <button
                  onClick={() => setExpandedId(isExpanded ? null : d.id)}
                  className="text-sm text-primary hover:underline font-medium inline-flex items-center gap-1"
                >
                  {isExpanded ? (
                    <>
                      Hide Full Digest <ChevronUp className="w-4 h-4" />
                    </>
                  ) : (
                    <>
                      View Full Digest <ChevronDown className="w-4 h-4" />
                    </>
                  )}
                </button>

                {isExpanded && (
                  <div className="mt-6 pt-4 border-t border-border/50 space-y-4">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>
                        Thread ID: <code>{d.thread_id}</code>
                      </span>
                      <button
                        onClick={() => handleLoadRawState(d)}
                        className="text-primary hover:underline"
                      >
                        Inspect Checkpoint State
                      </button>
                    </div>

                    {Boolean(rawStates[d.id]) && (
                      <pre className="p-3 rounded bg-black/60 text-xs text-green-400 overflow-x-auto max-h-64">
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
              </div>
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
