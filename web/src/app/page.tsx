'use client';

import { useEffect, useState } from 'react';
import {
  fetchFeed,
  fetchFeedback,
  submitFeedback,
  DigestDoc,
  DigestItem,
  SourceSnapshot,
} from '@/lib/api';
import { useRegion } from '@/lib/region-context';
import { DigestItemCard } from '@/components/DigestItemCard';
import { EvidenceDrawer } from '@/components/EvidenceDrawer';
import { FormattedText } from '@/components/FormattedText';
import { HeroOnboarding } from '@/components/HeroOnboarding';
import { RejectedDocsPanel } from '@/components/RejectedDocsPanel';
import { HelpCircle, RefreshCw } from 'lucide-react';

export default function MyFeed() {
  const { region } = useRegion();
  const [digests, setDigests] = useState<DigestDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [showHero, setShowHero] = useState(false);
  const [inspected, setInspected] = useState<{
    item: DigestItem;
    snapshot?: SourceSnapshot | null;
  } | null>(null);
  const [feedbackMap, setFeedbackMap] = useState<Record<string, 'useful' | 'not_relevant'>>({});

  const buildFeedbackMap = (
    rows: Awaited<ReturnType<typeof fetchFeedback>>
  ): Record<string, 'useful' | 'not_relevant'> => {
    const next: Record<string, 'useful' | 'not_relevant'> = {};
    for (const r of rows) {
      if (r.rating !== 'useful' && r.rating !== 'not_relevant') continue;
      if (r.digest_id && r.item_index != null) {
        next[`${r.digest_id}:${r.item_index}`] = r.rating;
      }
      if (r.digest_id && r.doc_id) {
        next[`${r.digest_id}:doc:${r.doc_id}`] = r.rating;
      }
    }
    return next;
  };

  const loadFeed = async (activeRegion: string) => {
    setLoading(true);
    const [data, fbRows] = await Promise.all([fetchFeed(activeRegion), fetchFeedback(200)]);
    setDigests(data || []);
    setFeedbackMap(buildFeedbackMap(fbRows));
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    Promise.all([fetchFeed(region), fetchFeedback(200)]).then(([data, fbRows]) => {
      if (!active) return;
      setDigests(data || []);
      setFeedbackMap(buildFeedbackMap(fbRows));
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [region]);

  const handleFeedback = async (
    digest: DigestDoc,
    item: DigestItem,
    idx: number,
    rating: 'useful' | 'not_relevant'
  ) => {
    const key = `${digest.id}:${idx}`;
    const docKey = item.id ? `${digest.id}:doc:${item.id}` : '';
    setFeedbackMap((prev) => ({
      ...prev,
      [key]: rating,
      ...(docKey ? { [docKey]: rating } : {}),
    }));
    try {
      await submitFeedback(digest.id, {
        item_index: idx,
        doc_id: item.id || `${digest.id}-${idx}`,
        title: item.title || digest.watch_topic,
        source_url: item.source_url,
        watch_topic: digest.watch_topic,
        section_slug: digest.section_slug,
        rating,
        doc_snippet: item.summary.slice(0, 500),
      });
    } catch (err) {
      console.error('Feedback error:', err);
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto space-y-4 pb-20">
        <div className="h-10 w-56 rounded-lg bg-secondary/40 animate-pulse" />
        <div className="h-44 rounded-2xl bg-secondary/30 animate-pulse" />
        <div className="h-36 rounded-xl bg-secondary/25 animate-pulse" />
      </div>
    );
  }

  const groupedDigests = digests.reduce((acc, digest) => {
    if (!acc[digest.watch_topic]) acc[digest.watch_topic] = [];
    acc[digest.watch_topic].push(digest);
    return acc;
  }, {} as Record<string, DigestDoc[]>);

  const hasDigests = Object.keys(groupedDigests).length > 0;

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-20">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold glow-text text-foreground mb-1.5">My Feed</h1>
          <p className="text-sm text-muted-foreground">
            Verified intelligence briefings across your <strong className="text-foreground">{region}</strong> watches.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {hasDigests && (
            <button
              type="button"
              onClick={() => setShowHero((prev) => !prev)}
              className="text-xs flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border hover:border-primary/40 text-muted-foreground hover:text-foreground transition-colors"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              {showHero ? 'Hide Overview' : 'How Dispatch Works'}
            </button>
          )}
          <button
            type="button"
            onClick={() => loadFeed(region)}
            className="text-xs flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border hover:border-primary/40 text-muted-foreground hover:text-foreground transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </header>

      <HeroOnboarding
        region={region}
        hasDigests={hasDigests}
        forceOpen={showHero}
        onDismiss={() => setShowHero(false)}
      />

      {hasDigests &&
        Object.entries(groupedDigests).map(([topic, topicDigests]) => (
          <section key={topic} className="space-y-4 pt-2">
            <div className="flex items-center gap-2.5 border-b border-border/60 pb-2">
              <div className="w-2 h-2 rounded-full bg-primary" />
              <h2 className="text-lg font-semibold text-foreground">{topic}</h2>
              <span className="text-xs text-muted-foreground px-2 py-0.5 rounded-full bg-secondary">
                {topicDigests.reduce((sum, d) => sum + (d.digest_draft?.length || 0), 0)} items
              </span>
            </div>

            {topicDigests.map((digest) => (
              <div key={digest.id} className="space-y-4">
                {digest.synthesis && (
                  <div className="glass-panel rounded-xl p-5 border-l-4 border-l-primary">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
                        Executive Summary • {digest.section_slug}
                      </p>
                      <span className="text-[11px] text-muted-foreground">
                        {new Date(digest.delivered_at || digest.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <FormattedText text={digest.synthesis} />
                  </div>
                )}

                {(digest.digest_draft || []).map((item, idx) => {
                  const key = `${digest.id}:${idx}`;
                  const docKey = item.id ? `${digest.id}:doc:${item.id}` : '';
                  const chosen = feedbackMap[key] || (docKey ? feedbackMap[docKey] : undefined);
                  const snap = item.id ? digest.source_snapshots?.[item.id] : null;
                  return (
                    <DigestItemCard
                      key={idx}
                      item={item}
                      onInspect={() => setInspected({ item, snapshot: snap })}
                      chosenRating={chosen}
                      onFeedback={(rating) => handleFeedback(digest, item, idx, rating)}
                    />
                  );
                })}

                <RejectedDocsPanel
                  docs={digest.rejected_docs}
                  digestId={digest.id}
                  watchTopic={digest.watch_topic}
                  sectionSlug={digest.section_slug}
                />
              </div>
            ))}
          </section>
        ))}

      <EvidenceDrawer
        item={inspected?.item || null}
        snapshot={inspected?.snapshot}
        onClose={() => setInspected(null)}
      />
    </div>
  );
}
