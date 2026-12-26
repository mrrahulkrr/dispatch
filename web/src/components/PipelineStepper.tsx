'use client';

import { useState } from 'react';
import clsx from 'clsx';
import { CheckCircle2, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';

const PIPELINE_STEPS = [
  { id: 'ingest', label: 'Reading sources' },
  { id: 'classify', label: 'Sorting by relevance' },
  { id: 'summarize', label: 'Writing summaries' },
  { id: 'impact_analyst', label: 'Why it matters' },
  { id: 'verify_citations', label: 'Checking quotes' },
  { id: 'synthesize', label: 'Writing your brief' },
  { id: 'final', label: 'Ready for review' },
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
        <span>What Dispatch is doing right now</span>
        {isRunning ? (
          <span className="flex items-center gap-1.5 text-primary">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> Working
          </span>
        ) : (
          <span className="text-primary">All done</span>
        )}
      </div>

      <ol className="flex flex-wrap gap-2 p-4">
        {PIPELINE_STEPS.map((step, idx) => {
          const done = isDone(step.id);
          const active = isRunning && idx === firstPendingIdx;
          return (
            <li
              key={step.id}
              className={clsx(
                'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px]',
                active
                  ? 'bg-mark font-semibold text-mark-foreground'
                  : done
                    ? 'bg-tint font-medium text-secondary-foreground'
                    : 'bg-well text-muted-foreground'
              )}
            >
              {done ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
              ) : active ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-border-strong text-[10px] tabular-nums"
                >
                  {idx + 1}
                </span>
              )}
              <span>{step.label}</span>
            </li>
          );
        })}
      </ol>

      <button
        type="button"
        onClick={() => setShowRawLogs(!showRawLogs)}
        aria-expanded={showRawLogs}
        className="flex w-full items-center justify-between border-t border-border px-5 py-3 text-[12.5px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
      >
        <span>
          {showRawLogs ? 'Hide' : 'Show'} the technical log ({logs.length} events)
        </span>
        {showRawLogs ? (
          <ChevronUp className="h-4 w-4" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        )}
      </button>

      {showRawLogs && (
        <div className="max-h-48 space-y-1 overflow-y-auto border-t border-border bg-well p-4 font-mono text-[11.5px] leading-relaxed text-foreground/80">
          {logs.map((log, i) => (
            <div key={i}>{log}</div>
          ))}
        </div>
      )}
    </section>
  );
}
