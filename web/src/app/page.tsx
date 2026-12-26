'use client';

import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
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
import { TodayGreeting } from '@/components/TodayGreeting';

export default function MyFeed() {
  const { region, regions } = useRegion();
  const [digests, setDigests] = useState<DigestDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [showGuide, setShowGuide] = useState(false);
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
      <div className="mx-auto max-w-4xl space-y-5 pb-24">
        <div className="h-4 w-40 animate-pulse rounded-full bg-tint" />
        <div className="h-12 w-80 animate-pulse rounded-2xl bg-tint" />
        <div className="h-4 w-full max-w-xl animate-pulse rounded-full bg-tint/70" />
        <div className="h-64 animate-pulse rounded-3xl border border-border bg-card" />
        <div className="h-44 animate-pulse rounded-3xl border border-border bg-card" />
      </div>
    );
  }

  const groupedDigests = digests.reduce((acc, digest) => {
    if (!acc[digest.watch_topic]) acc[digest.watch_topic] = [];
    acc[digest.watch_topic].push(digest);
    return acc;
  }, {} as Record<string, DigestDoc[]>);

  const topics = Object.entries(groupedDigests);
  const hasDigests = topics.length > 0;
  const itemsCount = digests.reduce((n, d) => n + (d.digest_draft?.length || 0), 0);
  const claimsChecked = digests.reduce(
    (n, d) =>
      n + (d.digest_draft || []).reduce((m, it) => m + (it.verification?.verified_count || 0), 0),
    0
  );
  const regionName = regions.find((r) => r.code === region)?.name ?? region;

  return (
    <div className="mx-auto max-w-4xl space-y-9 pb-24">
      <TodayGreeting
        regionName={regionName}
        itemsCount={itemsCount}
        claimsChecked={claimsChecked}
        hasDigests={hasDigests}
        guideOpen={showGuide}
        onToggleGuide={() => setShowGuide((prev) => !prev)}
        onRefresh={() => loadFeed(region)}
      />

      <HeroOnboarding
        hasDigests={hasDigests}
        forceOpen={showGuide || !hasDigests}
        onDismiss={() => setShowGuide(false)}
      />

      {hasDigests && (
        <div className="flex items-start gap-2.5 rounded-2xl bg-tint px-4 py-3.5 text-[13.5px] leading-relaxed text-secondary-foreground">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            <strong className="font-semibold">Yellow means checked.</strong> Each item below was
            matched word-for-word to its original document — open one to see the exact quote.
          </span>
        </div>
      )}

      {topics.map(([topic, topicDigests]) => {
        const topicItems = topicDigests.reduce(
          (sum, d) => sum + (d.digest_draft?.length || 0),
          0
        );
        return (
          <section key={topic} className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="space-y-2">
                <p className="kicker">Your watch</p>
                <h2 className="font-display text-[1.85rem] font-semibold leading-[1.05] tracking-[-0.03em] text-foreground text-balance sm:text-[2.1rem]">
                  {topic}
                </h2>
              </div>
              <span className="tag">
                {topicItems} {topicItems === 1 ? 'item' : 'items'} today
              </span>
            </div>

            {topicDigests.map((digest) => (
              <div key={digest.id} className="space-y-4">
                {digest.synthesis && (
                  <article className="rounded-3xl bg-tint p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-display text-[15px] font-semibold text-primary">
                        The short version
                      </p>
                      <div className="flex items-center gap-2 text-[12.5px] text-secondary-foreground/75">
                        <span className="capitalize">{digest.section_slug.replace(/-/g, ' ')}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {new Date(digest.delivered_at || digest.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                    <FormattedText
                      text={digest.synthesis}
                      className="mt-2.5 max-w-[68ch] space-y-3 text-[16.5px] leading-[1.65] text-foreground"
                    />
                  </article>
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
        );
      })}

      <EvidenceDrawer
        item={inspected?.item || null}
        snapshot={inspected?.snapshot}
        onClose={() => setInspected(null)}
      />
    </div>
  );
}
