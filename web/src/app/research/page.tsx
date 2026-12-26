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

  const fieldLabel = 'text-[13px] font-semibold text-foreground';

  return (
    <div className="mx-auto max-w-4xl pb-24">
      <PageHeader
        kicker={`Ask the desk · ${region}`}
        title="Ask the desk"
        description="Type a question or a topic. Dispatch reads the official sources, keeps what's relevant, and checks every sentence against the original text — so you get a short brief with the proof attached."
      />

      <form onSubmit={handleRun} className="panel mb-8 overflow-hidden">
        <div className="panel-head">
          <span>What do you want to know?</span>
          <span>{region} · on demand</span>
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_260px]">
            <div className="space-y-1.5">
              <label htmlFor="topic-input" className={fieldLabel}>
                Your question or topic
              </label>
              <input
                id="topic-input"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. FTC enforcement on AI this year"
                className="field"
                disabled={runActive}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="agent-select" className={fieldLabel}>
                Where should we look?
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
              <span className="mr-1 text-[12.5px] font-semibold text-muted-foreground">
                Or try one of these:
              </span>
              {suggestedTopics.map((t) => (
                <button
                  key={t}
                  type="button"
                  disabled={runActive}
                  onClick={() => setTopic(t)}
                  className="tag transition-colors hover:border-transparent hover:bg-tint hover:text-secondary-foreground disabled:opacity-50"
                >
                  {t}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-2.5">
              <label className="flex cursor-pointer items-center gap-2.5 text-[13.5px] text-muted-foreground">
                <input
                  type="checkbox"
                  checked={requireReview}
                  onChange={(e) => setRequireReview(e.target.checked)}
                  disabled={runActive}
                />
                Let me approve the draft before it&apos;s published
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 text-[13.5px] text-muted-foreground">
                <input
                  type="checkbox"
                  checked={deduplicate}
                  onChange={(e) => setDeduplicate(e.target.checked)}
                  disabled={runActive}
                />
                Skip documents I&apos;ve already seen
              </label>
            </div>

            {runActive ? (
              <button type="button" onClick={handleCancel} className="btn btn-danger">
                <StopCircle className="w-4 h-4" aria-hidden="true" /> Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!topic.trim() || !selectedSection}
                className="btn btn-primary"
              >
                <Search className="w-4 h-4" aria-hidden="true" /> Send to the desk
              </button>
            )}
          </div>
        </div>
      </form>

      <PipelineStepper completedNodes={completedNodes} isRunning={runActive} logs={logs} />

      {!result && !runActive && logs.length === 0 && (
        <div className="dx-rise rounded-3xl border border-border bg-card p-5 sm:p-6">
          <p className="kicker">What happens when you press send</p>
          <ol className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              {
                title: 'It reads the official sources',
                detail: 'Bills, rules, filings and papers from the desk you picked.',
              },
              {
                title: 'It keeps only what\u2019s relevant',
                detail: 'Everything else is set aside — and you can see what was left out.',
              },
              {
                title: 'It checks every sentence',
                detail: 'Each claim is matched word-for-word to the original text.',
              },
            ].map((step, idx) => (
              <li key={step.title} className="rounded-2xl bg-well p-4">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-tint text-[12px] font-bold text-primary">
                  {idx + 1}
                </span>
                <p className="mt-2.5 font-display text-[15.5px] font-semibold leading-snug tracking-[-0.01em] text-foreground">
                  {step.title}
                </p>
                <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                  {step.detail}
                </p>
              </li>
            ))}
          </ol>
        </div>
      )}

      {result && (
        <div className="space-y-6">
          {result.telemetry && (
            <div className="panel flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-2xl px-5 py-3.5 text-[12.5px] text-muted-foreground">
              <span className="font-semibold text-foreground">This run in numbers</span>
              <span className="tabular-nums">
                {result.telemetry.total_tokens.toLocaleString()} tokens
              </span>
              <span className="tabular-nums">
                about ${result.telemetry.estimated_usd_cost.toFixed(5)}
              </span>
              <span className="tabular-nums">
                relevance cut-off {result.calibrated_threshold ?? 0.5}
              </span>
              {(result.dedup_skipped_count ?? 0) > 0 && (
                <span className="text-primary tabular-nums">
                  {result.dedup_skipped_count} already seen, skipped
                </span>
              )}
              {result.telemetry.fallback_count > 0 && (
                <span className="text-primary tabular-nums">
                  {result.telemetry.fallback_count} retried on a backup model
                </span>
              )}
            </div>
          )}

          {result.warnings && result.warnings.length > 0 && (
            <div
              role="alert"
              className="space-y-1 rounded-2xl bg-rust-tint p-4 text-[13.5px] leading-relaxed text-destructive"
            >
              <p className="font-semibold">A couple of things went wrong on this run</p>
              {result.warnings.map((w, i) => (
                <p key={i} className="text-foreground/80">
                  — {w}
                </p>
              ))}
            </div>
          )}

          {result.status === 'awaiting_review' && (
            <div className="panel flex flex-wrap items-center justify-between gap-4 rounded-3xl p-5 sm:p-6">
              <div className="space-y-1.5">
                <p className="kicker">Your turn</p>
                <p className="font-display text-[1.5rem] font-semibold leading-tight tracking-[-0.025em] text-foreground">
                  Your draft is ready for a quick check
                </p>
                <p className="text-[13.5px] text-muted-foreground">
                  It&apos;s paused so nothing goes out before you&apos;ve seen it. Run{' '}
                  <span className="font-mono text-[12px] text-foreground">{result.run_id}</span>
                </p>
              </div>
              <Link href="/queue" className="btn btn-primary">
                Open the review queue →
              </Link>
            </div>
          )}

          {result.synthesis && (
            <article className="rounded-3xl bg-tint p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-display text-[15px] font-semibold text-primary">
                  The short version
                </p>
                <span className="text-[12.5px] capitalize text-secondary-foreground/75">
                  {selectedSection.replace(/-/g, ' ')}
                </span>
              </div>
              <FormattedText
                text={result.synthesis}
                className="mt-2.5 max-w-[68ch] space-y-3 text-[16.5px] leading-[1.65] text-foreground"
              />
            </article>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="kicker">Fresh from the desk</p>
              <h2 className="font-display text-[1.85rem] font-semibold leading-none tracking-[-0.03em] text-foreground">
                Your draft brief
              </h2>
            </div>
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
              {watchSaved ? 'Saved — we\u2019ll watch this' : 'Watch this every day'}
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
