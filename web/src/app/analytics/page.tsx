'use client';

import { useEffect, useState } from 'react';
import {
  fetchTelemetrySummary,
  fetchSourceHealth,
  TelemetrySummaryResponse,
  SourceHealthResponse,
} from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { Loader2, RefreshCw, ShieldAlert, CheckCircle2 } from 'lucide-react';

export default function TelemetryAnalyticsPage() {
  const [telemetry, setTelemetry] = useState<TelemetrySummaryResponse | null>(null);
  const [sourcesHealth, setSourcesHealth] = useState<SourceHealthResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    const [t, s] = await Promise.all([fetchTelemetrySummary(), fetchSourceHealth()]);
    setTelemetry(t);
    setSourcesHealth(s);
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    Promise.all([fetchTelemetrySummary(), fetchSourceHealth()]).then(([t, s]) => {
      if (!active) return;
      setTelemetry(t);
      setSourcesHealth(s);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  if (loading && !telemetry) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="animate-spin w-8 h-8 text-primary" aria-hidden="true" />
      </div>
    );
  }

  const totals = telemetry?.totals;

  return (
    <div className="mx-auto max-w-5xl space-y-8 pb-24">
      <PageHeader
        kicker="Behind the scenes · Usage"
        title="Usage & costs"
        description="What Dispatch has done for you, what it has cost, and how each source connection is holding up."
        actions={
          <button type="button" onClick={loadAll} className="btn btn-outline btn-sm">
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Refresh
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="panel p-5">
          <p className="text-[12.5px] font-semibold text-muted-foreground">Brief runs</p>
          <p className="mt-2.5 font-display text-[2.4rem] font-semibold leading-none tracking-[-0.03em] text-foreground tabular-nums">
            {totals?.tracked_runs ?? 0}
          </p>
          <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
            {totals?.total_digests ?? 0} briefs delivered
          </p>
        </div>
        <div className="panel p-5">
          <p className="text-[12.5px] font-semibold text-muted-foreground">Words read</p>
          <p className="mt-2.5 font-display text-[2.4rem] font-semibold leading-none tracking-[-0.03em] text-foreground tabular-nums">
            {(totals?.total_tokens ?? 0).toLocaleString()}
          </p>
          <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
            {totals?.llm_calls ?? 0} model calls
          </p>
        </div>
        <div className="panel p-5">
          <p className="text-[12.5px] font-semibold text-muted-foreground">Estimated cost</p>
          <p className="mt-2.5 font-display text-[2.4rem] font-semibold leading-none tracking-[-0.03em] text-primary tabular-nums">
            ${(totals?.total_usd_cost ?? 0).toFixed(4)}
          </p>
          <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
            about ${(totals?.avg_cost_per_run ?? 0).toFixed(5)} per run
          </p>
        </div>
        <div className="panel p-5">
          <p className="text-[12.5px] font-semibold text-muted-foreground">Retry rate</p>
          <p className="mt-2.5 font-display text-[2.4rem] font-semibold leading-none tracking-[-0.03em] text-foreground tabular-nums">
            {((totals?.fallback_rate ?? 0) * 100).toFixed(1)}%
          </p>
          <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
            {totals?.fallback_count ?? 0} retried on a backup model
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <section className="panel overflow-hidden">
          <div className="panel-head">
            <span>Which model did the work</span>
          </div>
          <div className="divide-y divide-border">
            {Object.keys(telemetry?.provider_breakdown || {}).length === 0 ? (
              <p className="p-5 text-[13.5px] text-muted-foreground">
                Nothing yet — this fills in after your first briefing.
              </p>
            ) : (
              Object.entries(telemetry?.provider_breakdown || {}).map(([provider, st]) => (
                <div
                  key={provider}
                  className="flex items-center justify-between gap-4 px-5 py-4 text-[13px]"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="font-semibold capitalize text-foreground">{provider}</p>
                    <p className="leading-relaxed text-muted-foreground">
                      {st.calls} calls · {st.errors} errors · avg {st.avg_latency_ms}ms (P95{' '}
                      {st.p95_latency_ms}ms)
                    </p>
                  </div>
                  <div className="shrink-0 text-right font-mono tabular-nums">
                    <p className="font-semibold text-primary">${st.usd_cost.toFixed(5)}</p>
                    <p className="text-muted-foreground">{st.tokens.toLocaleString()} tok</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="panel overflow-hidden">
          <div className="panel-head">
            <span>How long each step takes</span>
          </div>
          <div className="divide-y divide-border">
            {Object.keys(telemetry?.node_latencies || {}).length === 0 ? (
              <p className="p-5 text-[13.5px] text-muted-foreground">
                Nothing yet — timings appear after the first run.
              </p>
            ) : (
              Object.entries(telemetry?.node_latencies || {}).map(([node, st]) => (
                <div
                  key={node}
                  className="flex items-center justify-between gap-3 px-5 py-3 text-[13px]"
                >
                  <span className="font-mono text-[12.5px] text-foreground">{node}</span>
                  <span className="text-right text-muted-foreground tabular-nums">
                    avg <strong className="font-medium text-foreground">{st.avg_ms}ms</strong> · P95{' '}
                    <strong className="font-medium text-primary">{st.p95_ms}ms</strong> ({st.count}{' '}
                    runs)
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <section className="panel overflow-hidden">
        <div className="panel-head">
          <span>
            Source connections · {sourcesHealth?.total_sources ?? 0} watched
          </span>
          {sourcesHealth && sourcesHealth.open_breakers.length > 0 && (
            <span className="flex items-center gap-1.5 text-destructive">
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />{' '}
              {sourcesHealth.open_breakers.length} paused
            </span>
          )}
        </div>
        <div className="p-5">
          {!sourcesHealth || Object.keys(sourcesHealth.sources).length === 0 ? (
            <p className="text-[13.5px] text-muted-foreground">
              Connections are checked the first time a source is used in a run.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
              {Object.values(sourcesHealth.sources).map((src) => (
                <div key={src.source} className="space-y-1.5 rounded-2xl bg-well p-4 text-[13px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{src.source}</span>
                    <span
                      className={`tag ${
                        src.state === 'closed'
                          ? 'tag-primary'
                          : src.state === 'half_open'
                            ? 'tag-success'
                            : 'tag-danger'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" aria-hidden="true" />{' '}
                      {src.state === 'closed'
                        ? 'Healthy'
                        : src.state === 'half_open'
                        ? 'Recovering'
                        : 'Paused'}
                    </span>
                  </div>
                  <p className="leading-relaxed text-muted-foreground tabular-nums">
                    {src.total_calls} calls · {src.cache_hits} from cache · {src.failure_count}{' '}
                    failures
                  </p>
                  {src.last_error && (
                    <p className="truncate font-mono text-[11px] text-destructive">
                      {src.last_error}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="panel overflow-hidden">
        <div className="panel-head">
          <span>People &amp; organisations mentioned in your briefs</span>
        </div>
        <div className="flex flex-wrap gap-2 p-5">
          {!telemetry?.top_entities.length ? (
            <p className="text-[13.5px] text-muted-foreground">
              Nothing yet — names will collect here as briefs arrive.
            </p>
          ) : (
            telemetry.top_entities.map((ent) => (
              <span
                key={ent.entity_key}
                className="inline-flex items-center gap-2 rounded-full bg-well px-3 py-1.5 text-[13px] text-foreground"
              >
                <span className="font-medium">{ent.entity_name}</span>
                <span className="text-[11.5px] capitalize text-muted-foreground">
                  {ent.entity_type}
                </span>
                <span className="rounded-full bg-mark px-1.5 text-[11.5px] font-bold tabular-nums text-mark-foreground">
                  {ent.mention_count}
                </span>
              </span>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
