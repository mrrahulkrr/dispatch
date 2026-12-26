'use client';

import { useState } from 'react';
import clsx from 'clsx';
import { CheckCircle2, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';

const PIPELINE_STEPS = [
  { id: 'ingest', label: 'Ingest' },
  { id: 'classify', label: 'Classify' },
  { id: 'summarize', label: 'Summarize' },
  { id: 'impact_analyst', label: 'Impact' },
  { id: 'verify_citations', label: 'Verify claims' },
  { id: 'synthesize', label: 'Synthesize' },
  { id: 'final', label: 'Review / deliver' },
];

export function PipelineStepper({
  completedNodes,
  isRunning,
  logs,
}: {
  completedNodes: string[];
  isRunning: boolean;
  logs: string[];
}) {
  const [showRawLogs, setShowRawLogs] = useState(false);

  if (logs.length === 0 && !isRunning) return null;

  const isDone = (stepId: string) => {
    if (stepId === 'final') {
      return completedNodes.includes('hitl_review') || completedNodes.includes('deliver');
    }
    return completedNodes.includes(stepId);
  };

  const firstPendingIdx = PIPELINE_STEPS.findIndex((s) => !isDone(s.id));

  return (
    <section className="panel mb-8 overflow-hidden">
      <div className="panel-head">
        <span>LangGraph execution pipeline</span>
        {isRunning ? (
          <span className="flex items-center gap-1.5 text-primary">
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> Processing
          </span>
        ) : (
          <span className="text-success">Run complete</span>
        )}
      </div>

      <ol className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4 lg:grid-cols-7">
        {PIPELINE_STEPS.map((step, idx) => {
          const done = isDone(step.id);
          const active = isRunning && idx === firstPendingIdx;
          return (
            <li
              key={step.id}
              className={clsx(
                'flex items-center gap-2 px-3 py-2.5 text-xs',
                active
                  ? 'bg-mark font-medium text-mark-foreground'
                  : done
                  ? 'bg-card text-foreground'
                  : 'bg-card text-muted-foreground'
              )}
            >
              {done ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
              ) : active ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px] border border-border-strong font-mono text-[9px] tabular-nums"
                >
                  {idx + 1}
                </span>
              )}
              <span className="truncate">{step.label}</span>
            </li>
          );
        })}
      </ol>

      <button
        type="button"
        onClick={() => setShowRawLogs(!showRawLogs)}
        aria-expanded={showRawLogs}
        className="flex w-full items-center justify-between border-t border-border px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground transition-colors hover:text-foreground"
      >
        <span>Stream execution log ({logs.length} events)</span>
        {showRawLogs ? (
          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </button>

      {showRawLogs && (
        <div className="max-h-48 space-y-1 overflow-y-auto border-t border-border bg-ink-well p-4 font-mono text-[11px] leading-relaxed text-foreground/80">
          {logs.map((log, i) => (
            <div key={i}>{log}</div>
          ))}
        </div>
      )}
    </section>
  );
}
