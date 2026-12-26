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
import { PageHeader } from '@/components/PageHeader';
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
      <div className="max-w-3xl space-y-4 pb-20">
        <div className="h-3 w-32 animate-pulse rounded-[2px] bg-primary/25" />
        <div className="h-14 w-80 animate-pulse rounded-[2px] bg-secondary" />
        <div className="h-0.5 bg-foreground" />
        <div className="h-52 animate-pulse rounded-[2px] border border-border bg-card" />
        <div className="h-40 animate-pulse rounded-[2px] border border-border bg-card" />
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
    <div className="max-w-3xl space-y-10 pb-20">
      <PageHeader
        kicker={`My Feed · ${region}`}
        title="Today's briefing"
        description={
          <>
            Verified intelligence across your{' '}
            <strong className="font-semibold text-foreground">{region}</strong> watches.
          </>
        }
        actions={
          <>
            {hasDigests && (
              <button
                type="button"
                onClick={() => setShowHero((prev) => !prev)}
                className="btn btn-outline btn-sm"
                aria-expanded={showHero}
              >
                <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                {showHero ? 'Hide overview' : 'How Dispatch works'}
              </button>
            )}
            <button
              type="button"
              onClick={() => loadFeed(region)}
              className="btn btn-outline btn-sm"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Refresh
            </button>
          </>
        }
      />

      <HeroOnboarding
        region={region}
        hasDigests={hasDigests}
        forceOpen={showHero}
        onDismiss={() => setShowHero(false)}
      />

      {hasDigests &&
        Object.entries(groupedDigests).map(([topic, topicDigests]) => (
          <section key={topic} className="space-y-6">
            <div className="flex items-end justify-between gap-4 border-b-2 border-foreground pb-3">
              <h2 className="font-serif text-[2rem] font-semibold leading-none tracking-[-0.02em] text-foreground text-balance">
                {topic}
              </h2>
              <span className="tag shrink-0 tabular-nums">
                {topicDigests.reduce((sum, d) => sum + (d.digest_draft?.length || 0), 0)}{' '}
                {topicDigests.reduce((sum, d) => sum + (d.digest_draft?.length || 0), 0) === 1
                  ? 'item'
                  : 'items'}
              </span>
            </div>

            {topicDigests.map((digest) => (
              <div key={digest.id} className="space-y-5">
                {digest.synthesis && (
                  <div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <p className="kicker">Executive summary</p>
                      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                        {digest.section_slug}
                      </span>
                      <span className="ml-auto font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground tabular-nums">
                        {new Date(digest.delivered_at || digest.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="mt-3 border-t-2 border-foreground pt-5">
                      <FormattedText
                        text={digest.synthesis}
                        className="drop-cap max-w-[68ch] space-y-3 font-serif text-[19px] leading-[1.6] text-foreground"
                      />
                    </div>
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
