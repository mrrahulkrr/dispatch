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
    <div className="max-w-4xl pb-20">
      <PageHeader
        kicker="Human-in-the-loop · Editorial desk"
        title="Review queue"
        description="Verify claims, edit, and approve AI drafts before publication."
      />

      {pending.length === 0 ? (
        <div className="panel flex flex-col items-center gap-3 px-6 py-16 text-center">
          <span className="flex h-12 w-12 items-center justify-center bg-mark text-mark-foreground">
            <CheckCircle className="h-6 w-6" aria-hidden="true" />
          </span>
          <h2 className="mt-1 font-serif text-3xl font-semibold tracking-tight text-foreground">
            Desk clear
          </h2>
          <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
            No LangGraph checkpoints are currently paused for human review. Run a query in
            Research Station with review enabled to test HITL editing.
          </p>
          <Link href="/research" className="btn btn-primary mt-2">
            Run a research briefing
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="panel flex flex-col items-center justify-between gap-3 px-5 py-4 sm:flex-row">
            <span className="kicker">
              {pending.length} {pending.length === 1 ? 'draft' : 'drafts'} awaiting sign-off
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
              <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-foreground pb-4">
                <h2 className="font-serif text-[2rem] font-semibold leading-none tracking-[-0.02em] text-foreground">
                  Draft on the desk
                </h2>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleAction('reject')}
                    disabled={submitting}
                    className="btn btn-danger"
                  >
                    <XCircle className="w-4 h-4" aria-hidden="true" /> Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAction('edit')}
                    disabled={submitting}
                    className="btn btn-outline"
                  >
                    <Edit3 className="w-4 h-4" aria-hidden="true" /> Save edit &amp; publish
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
                    Approve
                  </button>
                </div>
              </div>

              <section className="panel overflow-hidden">
                <div className="panel-head">
                  <span>Executive summary</span>
                  <span>Editable</span>
                </div>
                <textarea
                  aria-label="Executive summary"
                  value={draft.synthesis || ''}
                  onChange={(e) => setDraft({ ...draft, synthesis: e.target.value })}
                  className="min-h-[120px] w-full resize-y bg-transparent p-5 font-serif text-[19px] leading-[1.6] text-foreground focus:outline-none focus:ring-2 focus:ring-inset focus:ring-mark"
                />
              </section>

              {draft.digest_draft?.map((item, idx) => {
                const snap = item.id ? draft.source_snapshots?.[item.id] : null;
                return (
                  <section
                    key={idx}
                    className="panel space-y-4 p-5 transition-colors focus-within:border-border-strong"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      {item.title && (
                        <h3 className="max-w-[52ch] font-serif text-[1.35rem] font-medium leading-[1.18] tracking-[-0.01em] text-foreground text-balance">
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
                      className="min-h-[100px] w-full resize-y rounded-[2px] bg-transparent p-1 text-[14px] leading-relaxed text-foreground focus:outline-none focus:ring-2 focus:ring-inset focus:ring-mark"
                    />
                    <div className="border-t border-border-strong pt-4">
                      <p className="kicker mb-2">Impact</p>
                      <textarea
                        aria-label={item.title ? `${item.title} impact` : 'Item impact note'}
                        value={item.impact_note}
                        onChange={(e) => handleEditSummary(idx, 'impact_note', e.target.value)}
                        className="min-h-[60px] w-full resize-y rounded-[2px] bg-transparent p-1 text-[14px] leading-relaxed text-foreground/90 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-mark"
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
              className="border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
            >
              Error fetching draft: {draft._error}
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
