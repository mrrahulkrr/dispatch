'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  fetchPendingDrafts,
  fetchDraft,
  resumeRun,
  PendingDraft,
  DigestItem,
  RejectedDoc,
  SourceSnapshot,
} from '@/lib/api';
import { useRegion } from '@/lib/region-context';
import { EvidenceDrawer, VerifiedBadge } from '@/components/EvidenceDrawer';
import { PageHeader } from '@/components/PageHeader';
import { RejectedDocsPanel } from '@/components/RejectedDocsPanel';
import { CheckCircle, XCircle, Edit3, Loader2 } from 'lucide-react';

interface DraftPayload {
  status: string;
  region?: string;
  watch_topic?: string;
  synthesis: string;
  digest_draft: DigestItem[];
  rejected_docs?: RejectedDoc[];
  source_snapshots?: Record<string, SourceSnapshot>;
  _error?: string;
}

export default function HumanReviewQueue() {
  const { refreshPendingCount } = useRegion();
  const [pending, setPending] = useState<PendingDraft[]>([]);
  const [selectedRun, setSelectedRun] = useState<string>('');
  const [draft, setDraft] = useState<DraftPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [inspected, setInspected] = useState<{
    item: DigestItem;
    snapshot?: SourceSnapshot | null;
  } | null>(null);

  const loadPending = async () => {
    setLoading(true);
    const data = await fetchPendingDrafts();
    setPending(data);
    if (data.length > 0) {
      setSelectedRun(data[0].run_id);
    } else {
      setSelectedRun('');
      setDraft(null);
    }
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    fetchPendingDrafts().then((data) => {
      if (!active) return;
      setPending(data);
      if (data.length > 0) {
        setSelectedRun(data[0].run_id);
      } else {
        setSelectedRun('');
        setDraft(null);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedRun) return;
    const runInfo = pending.find((p) => p.run_id === selectedRun);
    if (runInfo) {
      fetchDraft(runInfo.region || 'US', runInfo.slug, selectedRun).then((d) => {
        setDraft(d);
      });
    }
  }, [selectedRun, pending]);

  const handleAction = async (action: 'approve' | 'reject' | 'edit') => {
    if (!draft || !selectedRun) return;
    const runInfo = pending.find((p) => p.run_id === selectedRun);
    if (!runInfo) return;

    setSubmitting(true);
    await resumeRun(
      runInfo.region || 'US',
      runInfo.slug,
      selectedRun,
      action,
      draft.digest_draft,
      draft.synthesis
    );
    setSubmitting(false);
    setDraft(null);
    await Promise.all([loadPending(), refreshPendingCount()]);
  };

  const handleEditSummary = (idx: number, field: 'summary' | 'impact_note', value: string) => {
    if (!draft) return;
    const updatedItems = draft.digest_draft.map((item, i) =>
      i === idx ? { ...item, [field]: value } : item
    );
    setDraft({ ...draft, digest_draft: updatedItems });
  };

  if (loading && pending.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="animate-spin w-8 h-8 text-primary" aria-hidden="true" />
      </div>
    );
  }

  const activeRun = pending.find((p) => p.run_id === selectedRun);

  return (
    <div className="mx-auto max-w-4xl pb-24">
      <PageHeader
        kicker="Needs your OK"
        title="Review queue"
        description="Drafts Dispatch paused for a human check. Read them over, tweak anything that reads off, then publish or pass."
      />

      {pending.length === 0 ? (
        <div className="panel dx-rise flex flex-col items-center gap-3 rounded-3xl px-6 py-14 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-tint text-primary">
            <CheckCircle className="h-7 w-7" aria-hidden="true" />
          </span>
          <h2 className="mt-1 font-display text-[1.9rem] font-semibold leading-tight tracking-[-0.03em] text-foreground">
            You&apos;re all caught up
          </h2>
          <p className="max-w-md text-[14.5px] leading-relaxed text-muted-foreground">
            Nothing is waiting for your OK. New drafts land here whenever a watch is set to ask
            first.
          </p>
          <Link href="/research" className="btn btn-primary mt-2">
            Ask the desk for a briefing
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="panel flex flex-col items-center justify-between gap-3 px-5 py-4 sm:flex-row">
            <span className="kicker">
              {pending.length} {pending.length === 1 ? 'draft' : 'drafts'} waiting
            </span>
            <select
              value={selectedRun}
              onChange={(e) => setSelectedRun(e.target.value)}
              aria-label="Select pending draft"
              className="field w-full text-[13px] sm:w-auto sm:max-w-md"
            >
              {pending.map((p) => (
                <option key={p.run_id} value={p.run_id}>
                  [{p.region} • {p.slug}] {p.watch_topic || p.run_id}
                </option>
              ))}
            </select>
          </div>

          {draft && !draft._error ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="kicker">Your turn</p>
                  <h2 className="font-display text-[1.85rem] font-semibold leading-none tracking-[-0.03em] text-foreground">
                    {activeRun?.watch_topic || 'Draft ready for your check'}
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleAction('reject')}
                    disabled={submitting}
                    className="btn btn-danger"
                  >
                    <XCircle className="w-4 h-4" aria-hidden="true" /> Pass
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAction('edit')}
                    disabled={submitting}
                    className="btn btn-outline"
                  >
                    <Edit3 className="w-4 h-4" aria-hidden="true" /> Save edits &amp; publish
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAction('approve')}
                    disabled={submitting}
                    className="btn btn-success"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <CheckCircle className="w-4 h-4" aria-hidden="true" />
                    )}
                    Approve &amp; publish
                  </button>
                </div>
              </div>

              <section className="panel overflow-hidden rounded-3xl">
                <div className="panel-head">
                  <span>The short version — click to edit</span>
                  <span>Editable</span>
                </div>
                <textarea
                  aria-label="The short version"
                  value={draft.synthesis || ''}
                  onChange={(e) => setDraft({ ...draft, synthesis: e.target.value })}
                  className="min-h-[120px] w-full resize-y bg-transparent p-5 text-[16.5px] leading-[1.65] text-foreground focus:outline-none focus:ring-2 focus:ring-inset focus:ring-mark sm:p-6"
                />
              </section>

              {draft.digest_draft?.map((item, idx) => {
                const snap = item.id ? draft.source_snapshots?.[item.id] : null;
                return (
                  <section
                    key={idx}
                    className="panel space-y-4 p-5 transition-colors focus-within:border-border-strong sm:p-6"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      {item.title && (
                        <h3 className="max-w-[52ch] font-display text-[1.35rem] font-semibold leading-[1.2] tracking-[-0.02em] text-foreground text-balance">
                          {item.title}
                        </h3>
                      )}
                      <VerifiedBadge
                        item={item}
                        onInspect={() => setInspected({ item, snapshot: snap })}
                      />
                    </div>
                    <textarea
                      aria-label={item.title ? `${item.title} summary` : 'Item summary'}
                      value={item.summary}
                      onChange={(e) => handleEditSummary(idx, 'summary', e.target.value)}
                      className="min-h-[100px] w-full resize-y rounded-xl bg-well p-3.5 text-[14.5px] leading-[1.7] text-foreground focus:outline-none focus:ring-2 focus:ring-inset focus:ring-mark"
                    />
                    <div>
                      <p className="kicker mb-2">Why it matters</p>
                      <textarea
                        aria-label={item.title ? `${item.title} impact` : 'Item impact note'}
                        value={item.impact_note}
                        onChange={(e) => handleEditSummary(idx, 'impact_note', e.target.value)}
                        className="min-h-[60px] w-full resize-y rounded-xl bg-well p-3.5 text-[14.5px] leading-[1.7] text-foreground focus:outline-none focus:ring-2 focus:ring-inset focus:ring-mark"
                      />
                    </div>
                  </section>
                );
              })}

              <RejectedDocsPanel
                docs={draft.rejected_docs}
                digestId="live"
                watchTopic={draft.watch_topic || activeRun?.watch_topic || ''}
                sectionSlug={activeRun?.slug || 'policy-radar'}
              />
            </div>
          ) : draft?._error ? (
            <div
              role="alert"
              className="rounded-2xl bg-rust-tint p-4 text-[13.5px] text-destructive"
            >
              We couldn&apos;t load this draft: {draft._error}
            </div>
          ) : (
            <div className="flex justify-center p-12">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" aria-hidden="true" />
            </div>
          )}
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
