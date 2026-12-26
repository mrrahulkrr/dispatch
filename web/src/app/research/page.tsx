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
import { PageHeader } from '@/components/PageHeader';
import { PipelineStepper } from '@/components/PipelineStepper';
import { RejectedDocsPanel } from '@/components/RejectedDocsPanel';
import { Search, StopCircle, Clock, CheckCircle2 } from 'lucide-react';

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

  const fieldLabel = 'font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground';

  return (
    <div className="max-w-4xl pb-20">
      <PageHeader
        kicker={`Research Station · ${region}`}
        title="Ask the desk"
        description="Run an on-demand intelligence query across live MCP connectors with real-time citation verification."
      />

      <form onSubmit={handleRun} className="panel mb-8 overflow-hidden">
        <div className="panel-head">
          <span>New briefing request</span>
          <span>{region} · on demand</span>
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_260px]">
            <div className="space-y-1.5">
              <label htmlFor="topic-input" className={fieldLabel}>
                Watch topic
              </label>
              <input
                id="topic-input"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. FTC artificial intelligence enforcement"
                className="field"
                disabled={runActive}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="agent-select" className={fieldLabel}>
                Agent
              </label>
              <select
                id="agent-select"
                value={selectedSection}
                onChange={(e) => setSelectedSection(e.target.value)}
                className="field"
                disabled={runActive}
              >
                {sections.map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {suggestedTopics.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                Quick topics
              </span>
              {suggestedTopics.map((t) => (
                <button
                  key={t}
                  type="button"
                  disabled={runActive}
                  onClick={() => setTopic(t)}
                  className="tag transition-colors hover:border-transparent hover:bg-mark hover:text-mark-foreground disabled:opacity-50"
                >
                  {t}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={requireReview}
                  onChange={(e) => setRequireReview(e.target.checked)}
                  disabled={runActive}
                />
                Pause for human review before publishing to feed &amp; email
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={deduplicate}
                  onChange={(e) => setDeduplicate(e.target.checked)}
                  disabled={runActive}
                />
                Skip previously delivered documents (hash dedup)
              </label>
            </div>

            {runActive ? (
              <button type="button" onClick={handleCancel} className="btn btn-danger">
                <StopCircle className="w-4 h-4" aria-hidden="true" /> Cancel run
              </button>
            ) : (
              <button
                type="submit"
                disabled={!topic.trim() || !selectedSection}
                className="btn btn-primary"
              >
                <Search className="w-4 h-4" aria-hidden="true" /> Run research
              </button>
            )}
          </div>
        </div>
      </form>

      <PipelineStepper completedNodes={completedNodes} isRunning={runActive} logs={logs} />

      {result && (
        <div className="space-y-6">
          {result.telemetry && (
            <div className="panel flex flex-wrap items-center gap-x-5 gap-y-1.5 border-l-2 border-l-primary px-5 py-3 font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
              <span className="font-semibold text-foreground">Run telemetry</span>
              <span className="tabular-nums">
                Tokens {result.telemetry.total_tokens.toLocaleString()}
              </span>
              <span className="tabular-nums">
                Est. cost ${result.telemetry.estimated_usd_cost.toFixed(5)}
              </span>
              <span className="tabular-nums">
                Calibrated cutoff {result.calibrated_threshold ?? 0.5}
              </span>
              {(result.dedup_skipped_count ?? 0) > 0 && (
                <span className="text-primary tabular-nums">
                  Dedup skipped {result.dedup_skipped_count}
                </span>
              )}
              {result.telemetry.fallback_count > 0 && (
                <span className="text-primary tabular-nums">
                  Failovers {result.telemetry.fallback_count}
                </span>
              )}
            </div>
          )}

          {result.warnings && result.warnings.length > 0 && (
            <div
              role="alert"
              className="space-y-1 border border-destructive/50 bg-destructive/[0.06] p-4 text-xs leading-relaxed text-destructive"
            >
              <p className="font-mono font-semibold uppercase tracking-[0.16em]">
                Pipeline warnings
              </p>
              {result.warnings.map((w, i) => (
                <p key={i} className="text-foreground/80">
                  — {w}
                </p>
              ))}
            </div>
          )}

          {result.status === 'awaiting_review' && (
            <div className="panel flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="space-y-1.5">
                <p className="kicker">Human review required</p>
                <p className="font-serif text-2xl font-medium tracking-tight text-foreground">
                  Draft paused before publication
                </p>
                <p className="font-mono text-[11px] text-muted-foreground">
                  Run ID <span className="text-foreground">{result.run_id}</span>
                </p>
              </div>
              <Link href="/queue" className="btn btn-primary">
                Open review queue →
              </Link>
            </div>
          )}

          {result.synthesis && (
            <div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="kicker">Executive summary</p>
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                  {selectedSection}
                </span>
              </div>
              <div className="mt-3 border-t-2 border-foreground pt-5">
                <FormattedText
                  text={result.synthesis}
                  className="drop-cap max-w-[68ch] space-y-3 font-serif text-[19px] leading-[1.6] text-foreground"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-foreground pb-3">
            <h2 className="font-serif text-[2rem] font-semibold leading-none tracking-[-0.02em] text-foreground">
              Generated digest{' '}
              <span className="font-sans text-sm font-normal tracking-normal text-muted-foreground">
                / {result.digest_draft?.length || 0} items
              </span>
            </h2>
            <button
              type="button"
              onClick={handleConvertToWatch}
              disabled={watchSaved}
              className="btn btn-outline btn-sm"
            >
              {watchSaved ? (
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {watchSaved ? 'Saved as daily watch' : 'Convert to daily watch'}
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
