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
    <div className="max-w-5xl pb-20 space-y-8">
      <PageHeader
        kicker="Telemetry · Unit economics"
        title="Telemetry"
        description="Per-run token cost, provider failover tracking, MCP circuit breakers, and cross-border entity radar."
        actions={
          <button type="button" onClick={loadAll} className="btn btn-outline btn-sm">
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Refresh
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius)] border border-border bg-border md:grid-cols-4">
        <div className="bg-card p-5">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
            Tracked runs
          </p>
          <p className="mt-3 font-serif text-[2.6rem] font-semibold leading-none tracking-[-0.02em] text-foreground tabular-nums">
            {totals?.tracked_runs ?? 0}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            {totals?.total_digests ?? 0} delivered digests
          </p>
        </div>
        <div className="bg-card p-5">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
            Total tokens
          </p>
          <p className="mt-3 font-serif text-[2.6rem] font-semibold leading-none tracking-[-0.02em] text-foreground tabular-nums">
            {(totals?.total_tokens ?? 0).toLocaleString()}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">{totals?.llm_calls ?? 0} LLM calls</p>
        </div>
        <div className="bg-card p-5">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
            Total est. cost
          </p>
          <p className="mt-3 font-serif text-[2.6rem] font-semibold leading-none tracking-[-0.02em] text-primary tabular-nums">
            ${(totals?.total_usd_cost ?? 0).toFixed(4)}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            Avg ${(totals?.avg_cost_per_run ?? 0).toFixed(5)} / run
          </p>
        </div>
        <div className="bg-card p-5">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
            Failover rate
          </p>
          <p className="mt-3 font-serif text-[2.6rem] font-semibold leading-none tracking-[-0.02em] text-foreground tabular-nums">
            {((totals?.fallback_rate ?? 0) * 100).toFixed(1)}%
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            {totals?.fallback_count ?? 0} provider failovers
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <section className="panel overflow-hidden">
          <div className="panel-head">
            <span>LLM provider breakdown</span>
          </div>
          <div className="divide-y divide-border">
            {Object.keys(telemetry?.provider_breakdown || {}).length === 0 ? (
              <p className="p-5 text-xs text-muted-foreground">
                No LLM telemetry recorded yet.
              </p>
            ) : (
              Object.entries(telemetry?.provider_breakdown || {}).map(([provider, st]) => (
                <div
                  key={provider}
                  className="flex items-center justify-between gap-4 px-5 py-4 text-xs"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground">
                      {provider}
                    </p>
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
            <span>LangGraph node latencies</span>
          </div>
          <div className="divide-y divide-border">
            {Object.keys(telemetry?.node_latencies || {}).length === 0 ? (
              <p className="p-5 text-xs text-muted-foreground">
                No node timing events recorded yet.
              </p>
            ) : (
              Object.entries(telemetry?.node_latencies || {}).map(([node, st]) => (
                <div
                  key={node}
                  className="flex items-center justify-between gap-3 px-5 py-3 text-xs"
                >
                  <span className="font-mono text-foreground">{node}</span>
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
          <span>MCP connector circuit breakers · {sourcesHealth?.total_sources ?? 0} tracked</span>
          {sourcesHealth && sourcesHealth.open_breakers.length > 0 && (
            <span className="flex items-center gap-1 text-destructive">
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />{' '}
              {sourcesHealth.open_breakers.length} open
            </span>
          )}
        </div>
        <div className="p-5">
          {!sourcesHealth || Object.keys(sourcesHealth.sources).length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Breakers initialize lazily on first connector call in this server process.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-px overflow-hidden rounded-[var(--radius)] border border-border bg-border sm:grid-cols-2 md:grid-cols-3">
              {Object.values(sourcesHealth.sources).map((src) => (
                <div key={src.source} className="space-y-1.5 bg-card p-4 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-foreground">{src.source}</span>
                    <span
                      className={`tag ${
                        src.state === 'closed'
                          ? 'tag-success'
                          : src.state === 'half_open'
                          ? 'tag-primary'
                          : 'tag-danger'
                      }`}
                    >
                      <CheckCircle2 className="w-2.5 h-2.5" aria-hidden="true" /> {src.state}
                    </span>
                  </div>
                  <p className="leading-relaxed text-muted-foreground tabular-nums">
                    Calls {src.total_calls} · Cache hits {src.cache_hits} · Failures{' '}
                    {src.failure_count}
                  </p>
                  {src.last_error && (
                    <p className="truncate font-mono text-[10px] text-destructive">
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
          <span>Tracked entities across digests</span>
        </div>
        <div className="flex flex-wrap gap-1.5 p-5">
          {!telemetry?.top_entities.length ? (
            <p className="text-xs text-muted-foreground">No entities extracted yet.</p>
          ) : (
            telemetry.top_entities.map((ent) => (
              <span
                key={ent.entity_key}
                className="inline-flex items-center gap-2 rounded-[2px] border border-border bg-card px-2 py-1 text-xs text-foreground"
              >
                <span className="font-medium">{ent.entity_name}</span>
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                  {ent.entity_type}
                </span>
                <span className="bg-mark px-1 font-mono text-[10px] font-semibold tabular-nums text-mark-foreground">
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
