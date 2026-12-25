'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  fetchSections,
  createWatch,
  streamRegionRun,
  Section,
  StreamResultPayload,
  DigestItem,
  SourceSnapshot,
} from '@/lib/api';
import { useRegion } from '@/lib/region-context';
import { DigestItemCard } from '@/components/DigestItemCard';
import { EvidenceDrawer } from '@/components/EvidenceDrawer';
import { FormattedText } from '@/components/FormattedText';
import { PipelineStepper } from '@/components/PipelineStepper';
import { RejectedDocsPanel } from '@/components/RejectedDocsPanel';
import { Search, StopCircle, Clock, CheckCircle2, Cpu } from 'lucide-react';

export default function ResearchStation() {
  const { region, refreshPendingCount } = useRegion();
  const [sections, setSections] = useState<Section[]>([]);
  const [selectedSection, setSelectedSection] = useState('');
  const [topic, setTopic] = useState('');
  const [requireReview, setRequireReview] = useState(true);
  const [deduplicate, setDeduplicate] = useState(false);

  const [runActive, setRunActive] = useState(false);
  const [completedNodes, setCompletedNodes] = useState<string[]>([]);
  const [logs, setLogs] = useState<string[]>([]);
  const [result, setResult] = useState<StreamResultPayload | null>(null);
  const [watchSaved, setWatchSaved] = useState(false);
  const [inspected, setInspected] = useState<{
    item: DigestItem;
    snapshot?: SourceSnapshot | null;
  } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    fetchSections(region).then((s) => {
      setSections(s);
      if (s.length > 0) setSelectedSection(s[0].slug);
    });
  }, [region]);

  const activeSectionMeta = sections.find((s) => s.slug === selectedSection);
  const suggestedTopics = activeSectionMeta?.default_topics || [];

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || !selectedSection) return;

    const controller = new AbortController();
    abortRef.current = controller;

    setRunActive(true);
    setCompletedNodes([]);
    setLogs([`[${new Date().toLocaleTimeString()}] Starting ${region}/${selectedSection} run for "${topic}"...`]);
    setResult(null);
    setWatchSaved(false);

    try {
      await streamRegionRun(region, selectedSection, topic, {
        requireReview,
        deduplicate,
        signal: controller.signal,
        onProgress: (node) => {
          setCompletedNodes((prev) => (prev.includes(node) ? prev : [...prev, node]));
          setLogs((prev) => [...prev, `[${new Date().toLocaleTimeString()}] Completed step: ${node}`]);
        },
        onResult: (payload) => {
          setResult(payload);
          setLogs((prev) => [...prev, `[${new Date().toLocaleTimeString()}] Run ${payload.status}`]);
          void refreshPendingCount();
        },
        onError: (msg) => {
          setLogs((prev) => [...prev, `[${new Date().toLocaleTimeString()}] Error: ${msg}`]);
        },
      });
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setLogs((prev) => [...prev, `[${new Date().toLocaleTimeString()}] Cancelled by user`]);
      } else {
        const msg = err instanceof Error ? err.message : 'Unknown streaming error';
        setLogs((prev) => [...prev, `[${new Date().toLocaleTimeString()}] Error: ${msg}`]);
      }
    } finally {
      setRunActive(false);
      abortRef.current = null;
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const handleConvertToWatch = async () => {
    if (!topic.trim() || !selectedSection) return;
    const res = await createWatch(region, selectedSection, topic, 'Daily');
    if (!res._error) setWatchSaved(true);
  };

  return (
    <div className="max-w-4xl mx-auto pb-20">
      <header className="mb-8">
        <h1 className="text-3xl font-bold glow-text text-foreground mb-1.5">
          Research Station ({region})
        </h1>
        <p className="text-sm text-muted-foreground">
          Run an on-demand intelligence query across live MCP connectors with real-time citation verification.
        </p>
      </header>

      <div className="glass-panel p-6 rounded-2xl border border-primary/25 mb-8 space-y-4">
        <form onSubmit={handleRun} className="flex flex-col md:flex-row gap-4 items-end">
          <div className="flex-1 w-full space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Watch Topic
            </label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. FTC artificial intelligence enforcement"
              className="w-full bg-background border border-border rounded-lg px-3.5 py-2 text-sm text-foreground focus:outline-none focus:border-primary/60"
              disabled={runActive}
            />
          </div>
          <div className="w-full md:w-64 space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Agent
            </label>
            <select
              value={selectedSection}
              onChange={(e) => setSelectedSection(e.target.value)}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary/60"
              disabled={runActive}
            >
              {sections.map((s) => (
                <option key={s.slug} value={s.slug} className="bg-background">
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          {runActive ? (
            <button
              type="button"
              onClick={handleCancel}
              className="bg-destructive text-white px-5 py-2 rounded-lg text-sm font-semibold hover:bg-destructive/90 transition-colors flex items-center justify-center gap-2 h-10 w-full md:w-auto"
            >
              <StopCircle className="w-4 h-4" /> Cancel
            </button>
          ) : (
            <button
              type="submit"
              disabled={!topic.trim() || !selectedSection}
              className="bg-primary text-primary-foreground px-5 py-2 rounded-lg text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2 h-10 w-full md:w-auto"
            >
              <Search className="w-4 h-4" /> Run Research
            </button>
          )}
        </form>

        {suggestedTopics.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] text-muted-foreground">Quick topics:</span>
            {suggestedTopics.map((t) => (
              <button
                key={t}
                type="button"
                disabled={runActive}
                onClick={() => setTopic(t)}
                className="text-xs px-2.5 py-1 rounded-full bg-secondary/70 border border-border hover:border-primary/50 text-foreground/90 hover:text-primary transition-colors"
              >
                {t}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-6 pt-1">
          <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={requireReview}
              onChange={(e) => setRequireReview(e.target.checked)}
              disabled={runActive}
            />
            Pause for Human Review before publishing to Feed &amp; Email
          </label>
          <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={deduplicate}
              onChange={(e) => setDeduplicate(e.target.checked)}
              disabled={runActive}
            />
            Skip previously delivered documents (hash dedup)
          </label>
        </div>
      </div>

      <PipelineStepper completedNodes={completedNodes} isRunning={runActive} logs={logs} />

      {result && (
        <div className="space-y-6">
          {result.telemetry && (
            <div className="glass-panel px-4 py-3 rounded-xl border border-border/70 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5 text-foreground font-medium">
                <Cpu className="w-3.5 h-3.5 text-primary" /> Run Telemetry
              </span>
              <span>Tokens: {result.telemetry.total_tokens.toLocaleString()}</span>
              <span>Est. Cost: ${result.telemetry.estimated_usd_cost.toFixed(5)}</span>
              <span>Calibrated Cutoff: {result.calibrated_threshold ?? 0.5}</span>
              {(result.dedup_skipped_count ?? 0) > 0 && (
                <span className="text-primary">Dedup Skipped: {result.dedup_skipped_count}</span>
              )}
              {result.telemetry.fallback_count > 0 && (
                <span className="text-amber-400">Failovers: {result.telemetry.fallback_count}</span>
              )}
            </div>
          )}

          {result.warnings && result.warnings.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 space-y-1">
              <p className="font-semibold">Pipeline Warnings</p>
              {result.warnings.map((w, i) => (
                <p key={i}>• {w}</p>
              ))}
            </div>
          )}

          {result.status === 'awaiting_review' && (
            <div className="p-4 rounded-xl bg-primary/10 border border-primary/30 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-semibold text-foreground">Draft paused for Human Review</p>
                <p className="text-xs text-muted-foreground">
                  Run ID: <code>{result.run_id}</code>
                </p>
              </div>
              <Link
                href="/queue"
                className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90"
              >
                Open Review Queue →
              </Link>
            </div>
          )}

          {result.synthesis && (
            <div className="glass-panel p-5 rounded-xl border-l-4 border-l-primary">
              <p className="text-[11px] font-bold text-primary uppercase tracking-wider mb-2">
                Executive Summary
              </p>
              <FormattedText text={result.synthesis} />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-2">
            <h2 className="text-xl font-bold text-foreground">
              Generated Digest ({result.digest_draft?.length || 0} items)
            </h2>
            <button
              onClick={handleConvertToWatch}
              disabled={watchSaved}
              className="text-xs flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-primary/40 text-primary hover:bg-primary/10 disabled:opacity-60"
            >
              {watchSaved ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
              {watchSaved ? 'Saved as Daily Watch' : 'Convert to Daily Watch'}
            </button>
          </div>

          <div className="space-y-4">
            {result.digest_draft?.map((item, idx) => {
              const snap = item.id ? result.source_snapshots?.[item.id] : null;
              return (
                <DigestItemCard
                  key={idx}
                  item={item}
                  onInspect={() => setInspected({ item, snapshot: snap })}
                />
              );
            })}
          </div>

          <RejectedDocsPanel
            docs={result.rejected_docs}
            digestId="live"
            watchTopic={result.watch_topic || topic}
            sectionSlug={selectedSection}
          />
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
