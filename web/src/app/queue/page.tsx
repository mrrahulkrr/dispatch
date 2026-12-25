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
        <Loader2 className="animate-spin w-8 h-8 text-primary" />
      </div>
    );
  }

  const activeRun = pending.find((p) => p.run_id === selectedRun);

  return (
    <div className="max-w-4xl mx-auto pb-20">
      <header className="mb-10">
        <h1 className="text-3xl font-bold glow-text mb-2">✍️ Human Review Queue</h1>
        <p className="text-muted-foreground">Verify claims, edit, and approve AI drafts before publication.</p>
      </header>

      {pending.length === 0 ? (
        <div className="glass-panel p-12 text-center rounded-xl border border-dashed border-border/60 space-y-3">
          <CheckCircle className="w-10 h-10 text-emerald-400 mx-auto opacity-60" />
          <h2 className="text-lg font-bold text-foreground">All caught up</h2>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            No LangGraph checkpoints are currently paused for human review. Run a query in Research Station with review enabled to test HITL editing.
          </p>
          <div className="pt-2">
            <Link
              href="/research"
              className="inline-flex items-center px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90"
            >
              Run a Research Briefing
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="glass-panel p-4 rounded-xl border border-border/50 flex flex-col sm:flex-row justify-between items-center gap-4">
            <span className="font-medium text-foreground">{pending.length} Drafts Pending</span>
            <select
              value={selectedRun}
              onChange={(e) => setSelectedRun(e.target.value)}
              className="bg-background/50 border border-border rounded-md px-3 py-2 text-foreground focus:outline-none focus:border-primary/50 w-full sm:w-auto"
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
              <div className="flex flex-wrap justify-between items-center gap-4">
                <h2 className="text-xl font-bold">Draft Content</h2>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleAction('reject')}
                    disabled={submitting}
                    className="flex items-center gap-2 px-4 py-2 rounded-md font-medium bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors"
                  >
                    <XCircle className="w-4 h-4" /> Reject
                  </button>
                  <button
                    onClick={() => handleAction('edit')}
                    disabled={submitting}
                    className="flex items-center gap-2 px-4 py-2 rounded-md font-medium bg-secondary text-foreground hover:bg-secondary/80 transition-colors"
                  >
                    <Edit3 className="w-4 h-4" /> Save Edit &amp; Publish
                  </button>
                  <button
                    onClick={() => handleAction('approve')}
                    disabled={submitting}
                    className="flex items-center gap-2 px-6 py-2 rounded-md font-medium bg-green-500 text-black hover:bg-green-400 transition-colors"
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                    Approve
                  </button>
                </div>
              </div>

              <div className="glass-panel p-5 rounded-xl border border-border">
                <p className="text-xs font-bold text-primary mb-2 uppercase tracking-wider">
                  Executive Summary
                </p>
                <textarea
                  value={draft.synthesis || ''}
                  onChange={(e) => setDraft({ ...draft, synthesis: e.target.value })}
                  className="w-full bg-transparent text-foreground leading-relaxed resize-y focus:outline-none min-h-[100px]"
                />
              </div>

              {draft.digest_draft?.map((item, idx) => {
                const snap = item.id ? draft.source_snapshots?.[item.id] : null;
                return (
                  <div
                    key={idx}
                    className="glass-panel p-5 rounded-xl border border-border focus-within:border-primary/50 transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      {item.title && <h3 className="text-sm font-semibold text-primary">{item.title}</h3>}
                      <VerifiedBadge
                        item={item}
                        onInspect={() => setInspected({ item, snapshot: snap })}
                      />
                    </div>
                    <textarea
                      value={item.summary}
                      onChange={(e) => handleEditSummary(idx, 'summary', e.target.value)}
                      className="w-full bg-transparent text-foreground leading-relaxed resize-y focus:outline-none min-h-[100px]"
                    />
                    <div className="bg-primary/5 rounded-lg p-4 mt-4 border border-primary/20">
                      <p className="text-xs font-bold text-primary mb-2 uppercase tracking-wider">💡 Impact</p>
                      <textarea
                        value={item.impact_note}
                        onChange={(e) => handleEditSummary(idx, 'impact_note', e.target.value)}
                        className="w-full bg-transparent text-sm text-foreground/90 resize-y focus:outline-none min-h-[60px]"
                      />
                    </div>
                  </div>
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
            <div className="p-4 bg-red-500/10 text-red-400 rounded-xl border border-red-500/20">
              Error fetching draft: {draft._error}
            </div>
          ) : (
            <div className="flex justify-center p-12">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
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
