'use client';

import { useEffect, useState } from 'react';
import {
  fetchTelemetrySummary,
  fetchSourceHealth,
  TelemetrySummaryResponse,
  SourceHealthResponse,
} from '@/lib/api';
import { BarChart3, Loader2, RefreshCw, ShieldAlert, CheckCircle2, Tag } from 'lucide-react';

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
        <Loader2 className="animate-spin w-8 h-8 text-primary" />
      </div>
    );
  }

  const totals = telemetry?.totals;

  return (
    <div className="max-w-5xl mx-auto pb-20 space-y-8">
      <header className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold glow-text mb-2 flex items-center gap-2">
            <BarChart3 className="w-7 h-7 text-primary" /> Telemetry &amp; Unit Economics
          </h1>
          <p className="text-muted-foreground">
            Per-run token cost, provider failover tracking, MCP circuit breakers, and cross-border entity radar.
          </p>
        </div>
        <button
          onClick={loadAll}
          className="text-xs flex items-center gap-1.5 px-3 py-2 rounded-md border border-border hover:border-primary/40 text-muted-foreground hover:text-foreground"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </header>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="glass-panel p-5 rounded-xl border border-border/60">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Tracked Runs</p>
          <p className="text-2xl font-bold mt-1 text-foreground">{totals?.tracked_runs ?? 0}</p>
          <p className="text-[11px] text-muted-foreground mt-1">
            {totals?.total_digests ?? 0} delivered digests
          </p>
        </div>
        <div className="glass-panel p-5 rounded-xl border border-border/60">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Total Tokens</p>
          <p className="text-2xl font-bold mt-1 text-foreground">
            {(totals?.total_tokens ?? 0).toLocaleString()}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">{totals?.llm_calls ?? 0} LLM calls</p>
        </div>
        <div className="glass-panel p-5 rounded-xl border border-border/60">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Total Est. Cost</p>
          <p className="text-2xl font-bold mt-1 text-primary">
            ${(totals?.total_usd_cost ?? 0).toFixed(4)}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">
            Avg ${(totals?.avg_cost_per_run ?? 0).toFixed(5)} / run
          </p>
        </div>
        <div className="glass-panel p-5 rounded-xl border border-border/60">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Failover Rate</p>
          <p className="text-2xl font-bold mt-1 text-foreground">
            {((totals?.fallback_rate ?? 0) * 100).toFixed(1)}%
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">
            {totals?.fallback_count ?? 0} provider failovers
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="glass-panel rounded-xl border border-border/60 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border/50">
            <h2 className="text-sm font-semibold uppercase tracking-wider">LLM Provider Breakdown</h2>
          </div>
          <div className="p-4 space-y-3">
            {Object.keys(telemetry?.provider_breakdown || {}).length === 0 ? (
              <p className="text-xs text-muted-foreground">No LLM telemetry recorded yet.</p>
            ) : (
              Object.entries(telemetry?.provider_breakdown || {}).map(([provider, st]) => (
                <div key={provider} className="p-3 rounded-lg bg-secondary/15 border border-border/40 flex justify-between items-center text-xs">
                  <div>
                    <p className="font-semibold uppercase text-foreground">{provider}</p>
                    <p className="text-muted-foreground">
                      {st.calls} calls • {st.errors} errors • avg {st.avg_latency_ms}ms (P95 {st.p95_latency_ms}ms)
                    </p>
                  </div>
                  <div className="text-right font-mono">
                    <p className="text-primary font-semibold">${st.usd_cost.toFixed(5)}</p>
                    <p className="text-muted-foreground">{st.tokens.toLocaleString()} tok</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="glass-panel rounded-xl border border-border/60 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border/50">
            <h2 className="text-sm font-semibold uppercase tracking-wider">LangGraph Node Latencies</h2>
          </div>
          <div className="p-4 space-y-2.5">
            {Object.keys(telemetry?.node_latencies || {}).length === 0 ? (
              <p className="text-xs text-muted-foreground">No node timing events recorded yet.</p>
            ) : (
              Object.entries(telemetry?.node_latencies || {}).map(([node, st]) => (
                <div key={node} className="flex items-center justify-between text-xs p-2.5 rounded bg-secondary/15">
                  <span className="font-mono text-foreground">{node}</span>
                  <span className="text-muted-foreground">
                    avg <strong className="text-foreground">{st.avg_ms}ms</strong> • P95{' '}
                    <strong className="text-primary">{st.p95_ms}ms</strong> ({st.count} runs)
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <section className="glass-panel rounded-xl border border-border/60 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border/50 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider">
            MCP Connector Circuit Breakers ({sourcesHealth?.total_sources ?? 0} Active Tracked)
          </h2>
          {sourcesHealth && sourcesHealth.open_breakers.length > 0 && (
            <span className="text-xs text-red-400 flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5" /> {sourcesHealth.open_breakers.length} Open Breaker(s)
            </span>
          )}
        </div>
        <div className="p-4">
          {!sourcesHealth || Object.keys(sourcesHealth.sources).length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Breakers initialize lazily on first connector call in this server process.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {Object.values(sourcesHealth.sources).map((src) => (
                <div key={src.source} className="p-3 rounded-lg bg-secondary/15 border border-border/40 space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-foreground">{src.source}</span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded uppercase text-[10px] font-semibold ${
                        src.state === 'closed'
                          ? 'bg-green-500/15 text-green-400'
                          : src.state === 'half_open'
                          ? 'bg-yellow-500/15 text-yellow-300'
                          : 'bg-red-500/15 text-red-400'
                      }`}
                    >
                      <CheckCircle2 className="w-2.5 h-2.5" /> {src.state}
                    </span>
                  </div>
                  <p className="text-muted-foreground">
                    Calls: {src.total_calls} • Cache Hits: {src.cache_hits} • Failures: {src.failure_count}
                  </p>
                  {src.last_error && <p className="text-[11px] text-red-400 truncate">{src.last_error}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="glass-panel rounded-xl border border-border/60 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border/50">
          <h2 className="text-sm font-semibold uppercase tracking-wider flex items-center gap-2">
            <Tag className="w-4 h-4 text-primary" /> Tracked Entities Across Digests
          </h2>
        </div>
        <div className="p-4 flex flex-wrap gap-2">
          {!telemetry?.top_entities.length ? (
            <p className="text-xs text-muted-foreground">No entities extracted yet.</p>
          ) : (
            telemetry.top_entities.map((ent) => (
              <span
                key={ent.entity_key}
                className="text-xs px-3 py-1.5 rounded-full bg-primary/10 border border-primary/25 text-foreground flex items-center gap-2"
              >
                <span className="font-medium">{ent.entity_name}</span>
                <span className="text-[10px] uppercase text-muted-foreground">{ent.entity_type}</span>
                <span className="text-[10px] font-mono bg-background/60 px-1.5 rounded text-primary">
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
