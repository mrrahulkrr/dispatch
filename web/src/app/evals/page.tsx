'use client';

import { useEffect, useState } from 'react';
import {
  fetchEvalMetrics,
  promoteFeedbackToGolden,
  EvalMetricsResponse,
} from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { Loader2, RefreshCw, Sparkles, Check, AlertTriangle } from 'lucide-react';

export default function EvalAndDriftPage() {
  const [data, setData] = useState<EvalMetricsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [promotingId, setPromotingId] = useState<string | null>(null);

  const loadMetrics = async () => {
    setLoading(true);
    const res = await fetchEvalMetrics();
    setData(res);
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    fetchEvalMetrics().then((res) => {
      if (!active) return;
      setData(res);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const handlePromote = async (feedbackId: string) => {
    setPromotingId(feedbackId);
    try {
      await promoteFeedbackToGolden(feedbackId);
      await loadMetrics();
    } catch (err) {
      console.error('Failed to promote feedback:', err);
    } finally {
      setPromotingId(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="animate-spin w-8 h-8 text-primary" aria-hidden="true" />
      </div>
    );
  }

  const fb = data?.live_feedback;
  const hitl = data?.hitl_edits;

  return (
    <div className="max-w-5xl pb-20 space-y-8">
      <PageHeader
        kicker="Eval & drift · Calibration"
        title="Eval & drift"
        description="Golden benchmark F1, adaptive threshold feedback loops, and HITL editorial agreement."
        actions={
          <button type="button" onClick={loadMetrics} className="btn btn-outline btn-sm">
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Refresh
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius)] border border-border bg-border md:grid-cols-4">
        <div className="bg-card p-5">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
            Live precision
          </p>
          <p className="mt-3 font-serif text-[2.6rem] font-semibold leading-none tracking-[-0.02em] text-foreground tabular-nums">
            {fb?.precision != null ? `${(fb.precision * 100).toFixed(1)}%` : '—'}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            {fb?.useful ?? 0} useful / {fb?.not_relevant ?? 0} noisy
          </p>
        </div>
        <div className="bg-card p-5">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
            Recall proxy
          </p>
          <p className="mt-3 font-serif text-[2.6rem] font-semibold leading-none tracking-[-0.02em] text-foreground tabular-nums">
            {fb?.recall_proxy != null ? `${(fb.recall_proxy * 100).toFixed(1)}%` : '—'}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            {fb?.recovered_false_negative ?? 0} false negatives recovered
          </p>
        </div>
        <div className="bg-card p-5">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
            Live F1 score
          </p>
          <p className="mt-3 font-serif text-[2.6rem] font-semibold leading-none tracking-[-0.02em] text-primary tabular-nums">
            {fb?.f1 != null ? `${(fb.f1 * 100).toFixed(1)}%` : '—'}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">{fb?.total ?? 0} analyst signals</p>
        </div>
        <div className="bg-card p-5">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
            HITL agreement
          </p>
          <p className="mt-3 whitespace-nowrap font-serif text-[2rem] font-semibold leading-none tracking-[-0.02em] text-foreground tabular-nums">
            {hitl ? `${hitl.approve}A / ${hitl.edit}E / ${hitl.reject}R` : '—'}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">Approve / edit / reject logs</p>
        </div>
      </div>

      <section className="panel overflow-hidden">
        <div className="panel-head">
          <span>Golden benchmark matrix · {data?.sections.length ?? 0} agents</span>
          <span className="hidden normal-case tracking-normal sm:inline">
            <code>python -m backend.evals.run_evals --section &lt;slug&gt;</code>
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-foreground text-left">
                {['Agent', 'Region', 'Golden docs', 'Precision', 'Recall', 'F1'].map((h, i) => (
                  <th
                    key={h}
                    scope="col"
                    className={`px-4 py-3 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground ${
                      i > 1 ? 'text-right' : ''
                    }`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data?.sections.map((s) => (
                <tr key={s.slug} className="border-t border-border hover:bg-ink-well/60">
                  <td className="px-4 py-3 font-medium text-foreground">{s.name}</td>
                  <td className="px-4 py-3 font-mono text-[11px] text-muted-foreground">
                    {s.region}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                    {s.golden_docs_count}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                    {s.precision != null ? s.precision.toFixed(3) : '—'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                    {s.recall != null ? s.recall.toFixed(3) : '—'}
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums ${
                      s.f1 != null ? 'text-primary' : 'text-muted-foreground'
                    }`}
                  >
                    {s.f1 != null ? s.f1.toFixed(3) : 'Not run'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel overflow-hidden">
        <div className="panel-head">
          <span>Recent analyst feedback &amp; false-negative recoveries</span>
        </div>
        {!data?.recent_feedback.length ? (
          <div className="px-6 py-10 text-center text-xs text-muted-foreground">
            <AlertTriangle className="mx-auto mb-2 h-5 w-5 opacity-50" aria-hidden="true" />
            No feedback recorded yet. Rate items in My Feed or recover dropped documents to
            calibrate thresholds.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {data.recent_feedback.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`tag ${
                        item.rating === 'useful'
                          ? 'tag-success'
                          : item.rating === 'recovered_false_negative'
                          ? 'tag-primary'
                          : 'tag-danger'
                      }`}
                    >
                      {item.rating.replace(/_/g, ' ')}
                    </span>
                    <span className="text-[13px] font-medium text-foreground">
                      {item.title || item.doc_id}
                    </span>
                  </div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                    {item.section_slug} · {item.watch_topic}
                    {item.similarity_score != null
                      ? ` · sim ${item.similarity_score.toFixed(3)}`
                      : ''}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={item.promoted_to_golden || promotingId === item.id}
                  onClick={() => handlePromote(item.id)}
                  className={`btn btn-sm shrink-0 border ${
                    item.promoted_to_golden
                      ? 'border-transparent bg-mark text-mark-foreground'
                      : 'border-foreground/35 text-foreground hover:border-transparent hover:bg-mark hover:text-mark-foreground'
                  }`}
                >
                  {item.promoted_to_golden ? (
                    <>
                      <Check className="w-3.5 h-3.5" aria-hidden="true" /> In golden set
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" /> Promote to golden
                      set
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
