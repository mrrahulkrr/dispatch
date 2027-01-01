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
    <div className="mx-auto max-w-5xl space-y-8 pb-24">
      <PageHeader
        kicker="Behind the scenes · Quality"
        title="Quality checks"
        description="How good Dispatch is at keeping the signal and dropping the noise — measured against documents our analysts labelled by hand."
        actions={
          <button type="button" onClick={loadMetrics} className="btn btn-outline btn-sm">
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Refresh
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="panel p-5">
          <p className="text-[12.5px] font-semibold text-muted-foreground">Signal quality</p>
          <p className="mt-2.5 font-display text-[2.4rem] font-semibold leading-none tracking-[-0.03em] text-foreground tabular-nums">
            {fb?.precision != null ? `${(fb.precision * 100).toFixed(1)}%` : '—'}
          </p>
          <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
            {fb?.useful ?? 0} helpful · {fb?.not_relevant ?? 0} off-topic
          </p>
        </div>
        <div className="panel p-5">
          <p className="text-[12.5px] font-semibold text-muted-foreground">Coverage</p>
          <p className="mt-2.5 font-display text-[2.4rem] font-semibold leading-none tracking-[-0.03em] text-foreground tabular-nums">
            {fb?.recall_proxy != null ? `${(fb.recall_proxy * 100).toFixed(1)}%` : '—'}
          </p>
          <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
            {fb?.recovered_false_negative ?? 0} misses brought back
          </p>
        </div>
        <div className="panel p-5">
          <p className="text-[12.5px] font-semibold text-muted-foreground">Overall (F1)</p>
          <p className="mt-2.5 font-display text-[2.4rem] font-semibold leading-none tracking-[-0.03em] text-primary tabular-nums">
            {fb?.f1 != null ? `${(fb.f1 * 100).toFixed(1)}%` : '—'}
          </p>
          <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
            {fb?.total ?? 0} ratings so far
          </p>
        </div>
        <div className="panel p-5">
          <p className="text-[12.5px] font-semibold text-muted-foreground">Human decisions</p>
          <p className="mt-2.5 whitespace-nowrap font-display text-[1.9rem] font-semibold leading-none tracking-[-0.03em] text-foreground tabular-nums">
            {hitl ? `${hitl.approve} / ${hitl.edit} / ${hitl.reject}` : '—'}
          </p>
          <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
            approved · edited · passed
          </p>
        </div>
      </div>

      <section className="panel overflow-hidden">
        <div className="panel-head">
          <span>By desk · hand-labelled test set ({data?.sections.length ?? 0})</span>
          <details className="hidden text-right font-normal sm:block">
            <summary className="cursor-pointer list-none font-semibold hover:text-foreground">
              Run it yourself
            </summary>
            <code className="mt-1 block font-mono text-[11.5px]">
              python -m backend.evals.run_evals --section &lt;slug&gt;
            </code>
          </details>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[13.5px]">
            <thead>
              <tr className="border-b border-border text-left">
                {['Desk', 'Region', 'Test docs', 'Precision', 'Recall', 'F1'].map((h, i) => (
                  <th
                    key={h}
                    scope="col"
                    className={`px-4 py-3 text-[12px] font-semibold text-muted-foreground ${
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
                <tr key={s.slug} className="border-t border-border hover:bg-well/70">
                  <td className="px-4 py-3.5 font-medium text-foreground">{s.name}</td>
                  <td className="px-4 py-3.5 text-[12.5px] text-muted-foreground">{s.region}</td>
                  <td className="px-4 py-3.5 text-right font-mono text-[12.5px] tabular-nums">
                    {s.golden_docs_count}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-[12.5px] tabular-nums">
                    {s.precision != null ? s.precision.toFixed(3) : '—'}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-[12.5px] tabular-nums">
                    {s.recall != null ? s.recall.toFixed(3) : '—'}
                  </td>
                  <td
                    className={`px-4 py-3.5 text-right font-mono text-[12.5px] font-semibold tabular-nums ${
                      s.f1 != null ? 'text-primary' : 'text-muted-foreground'
                    }`}
                  >
                    {s.f1 != null ? s.f1.toFixed(3) : 'Not run yet'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel overflow-hidden">
        <div className="panel-head">
          <span>Your recent ratings and brought-back documents</span>
        </div>
        {!data?.recent_feedback.length ? (
          <div className="px-6 py-10 text-center text-[13.5px] text-muted-foreground">
            <AlertTriangle className="mx-auto mb-2.5 h-5 w-5 opacity-50" aria-hidden="true" />
            <p className="mx-auto max-w-md leading-relaxed">
              No ratings yet. Use the thumbs on Today&apos;s brief — or bring back a document
              Dispatch left out — and it will show up here to help tune what you see next.
            </p>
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
                      {item.rating === 'useful'
                        ? 'Helpful'
                        : item.rating === 'recovered_false_negative'
                        ? 'Missed, brought back'
                        : 'Off-topic'}
                    </span>
                    <span className="text-[13.5px] font-medium text-foreground">
                      {item.title || item.doc_id}
                    </span>
                  </div>
                  <p className="text-[12.5px] text-muted-foreground">
                    <span className="capitalize">
                      {item.section_slug.replace(/-/g, ' ')}
                    </span>{' '}
                    · {item.watch_topic}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={item.promoted_to_golden || promotingId === item.id}
                  onClick={() => handlePromote(item.id)}
                  className={`btn btn-sm shrink-0 ${
                    item.promoted_to_golden ? 'border-transparent bg-primary text-primary-foreground' : 'btn-outline'
                  }`}
                >
                  {item.promoted_to_golden ? (
                    <>
                      <Check className="w-3.5 h-3.5" aria-hidden="true" /> In the test set
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" /> Add to the test set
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
