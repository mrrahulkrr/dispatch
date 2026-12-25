'use client';

import { useEffect, useState } from 'react';
import {
  fetchEvalMetrics,
  promoteFeedbackToGolden,
  EvalMetricsResponse,
} from '@/lib/api';
import { Gauge, Loader2, RefreshCw, Sparkles, Check, AlertTriangle } from 'lucide-react';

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
        <Loader2 className="animate-spin w-8 h-8 text-primary" />
      </div>
    );
  }

  const fb = data?.live_feedback;
  const hitl = data?.hitl_edits;

  return (
    <div className="max-w-5xl mx-auto pb-20 space-y-8">
      <header className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold glow-text mb-2 flex items-center gap-2">
            <Gauge className="w-7 h-7 text-primary" /> Eval &amp; Drift Console
          </h1>
          <p className="text-muted-foreground">
            Golden benchmark F1, adaptive threshold feedback loops, and HITL editorial agreement.
          </p>
        </div>
        <button
          onClick={loadMetrics}
          className="text-xs flex items-center gap-1.5 px-3 py-2 rounded-md border border-border hover:border-primary/40 text-muted-foreground hover:text-foreground"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </header>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="glass-panel p-5 rounded-xl border border-border/60">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Live Precision</p>
          <p className="text-2xl font-bold mt-1 text-foreground">
            {fb?.precision != null ? `${(fb.precision * 100).toFixed(1)}%` : '—'}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">
            {fb?.useful ?? 0} useful / {fb?.not_relevant ?? 0} noisy
          </p>
        </div>
        <div className="glass-panel p-5 rounded-xl border border-border/60">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Recall Proxy</p>
          <p className="text-2xl font-bold mt-1 text-foreground">
            {fb?.recall_proxy != null ? `${(fb.recall_proxy * 100).toFixed(1)}%` : '—'}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">
            {fb?.recovered_false_negative ?? 0} false negatives recovered
          </p>
        </div>
        <div className="glass-panel p-5 rounded-xl border border-border/60">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Live F1 Score</p>
          <p className="text-2xl font-bold mt-1 text-primary">
            {fb?.f1 != null ? `${(fb.f1 * 100).toFixed(1)}%` : '—'}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">
            {fb?.total ?? 0} analyst signals
          </p>
        </div>
        <div className="glass-panel p-5 rounded-xl border border-border/60">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">HITL Agreement</p>
          <p className="text-2xl font-bold mt-1 text-foreground">
            {hitl ? `${hitl.approve}A / ${hitl.edit}E / ${hitl.reject}R` : '—'}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">Approve / Edit / Reject logs</p>
        </div>
      </div>

      <section className="glass-panel rounded-xl border border-border/60 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border/50 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-foreground">
            Golden Benchmark Matrix ({data?.sections.length ?? 0} Agents)
          </h2>
          <span className="text-xs text-muted-foreground">
            Run <code>python -m backend.evals.run_evals --section &lt;slug&gt;</code>
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-secondary/30 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-2.5">Agent</th>
                <th className="text-left px-4 py-2.5">Region</th>
                <th className="text-right px-4 py-2.5">Golden Docs</th>
                <th className="text-right px-4 py-2.5">Precision</th>
                <th className="text-right px-4 py-2.5">Recall</th>
                <th className="text-right px-4 py-2.5">F1</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {data?.sections.map((s) => (
                <tr key={s.slug} className="hover:bg-secondary/15">
                  <td className="px-4 py-2.5 font-medium text-foreground">{s.name}</td>
                  <td className="px-4 py-2.5 text-xs text-muted-foreground">{s.region}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-xs">{s.golden_docs_count}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-xs">
                    {s.precision != null ? s.precision.toFixed(3) : '—'}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-xs">
                    {s.recall != null ? s.recall.toFixed(3) : '—'}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold text-primary">
                    {s.f1 != null ? s.f1.toFixed(3) : 'Not Run'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="glass-panel rounded-xl border border-border/60 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border/50">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-foreground">
            Recent Analyst Feedback &amp; False-Negative Recoveries
          </h2>
        </div>
        {!data?.recent_feedback.length ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            <AlertTriangle className="w-6 h-6 mx-auto mb-2 opacity-30" />
            No feedback recorded yet. Rate items in My Feed or recover dropped documents to calibrate thresholds.
          </div>
        ) : (
          <div className="divide-y divide-border/40">
            {data.recent_feedback.map((item) => (
              <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded ${
                        item.rating === 'useful'
                          ? 'bg-green-500/15 text-green-400'
                          : item.rating === 'recovered_false_negative'
                          ? 'bg-primary/15 text-primary'
                          : 'bg-red-500/15 text-red-400'
                      }`}
                    >
                      {item.rating.replace(/_/g, ' ')}
                    </span>
                    <span className="text-xs font-medium text-foreground">{item.title || item.doc_id}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {item.section_slug} • {item.watch_topic}
                    {item.similarity_score != null ? ` • sim ${item.similarity_score.toFixed(3)}` : ''}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={item.promoted_to_golden || promotingId === item.id}
                  onClick={() => handlePromote(item.id)}
                  className={`text-xs inline-flex items-center gap-1.5 px-3 py-1.5 rounded border transition-colors shrink-0 ${
                    item.promoted_to_golden
                      ? 'border-green-500/40 bg-green-500/10 text-green-400'
                      : 'border-primary/40 text-primary hover:bg-primary/10'
                  }`}
                >
                  {item.promoted_to_golden ? (
                    <>
                      <Check className="w-3.5 h-3.5" /> In Golden Set
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" /> Promote to Golden Set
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
