'use client';

import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';

const PIPELINE_STEPS = [
  { id: 'ingest', label: 'Ingest' },
  { id: 'classify', label: 'Classify' },
  { id: 'summarize', label: 'Summarize' },
  { id: 'impact_analyst', label: 'Impact' },
  { id: 'verify_citations', label: 'Verify Claims' },
  { id: 'synthesize', label: 'Synthesize' },
  { id: 'final', label: 'Review / Deliver' },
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
    <div className="glass-panel rounded-xl border border-border overflow-hidden mb-8">
      <div className="p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            LangGraph Execution Pipeline
          </span>
          {isRunning ? (
            <span className="text-xs flex items-center gap-1.5 text-primary font-medium">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Processing...
            </span>
          ) : (
            <span className="text-xs text-emerald-400 font-medium">Run Complete</span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {PIPELINE_STEPS.map((step, idx) => {
            const done = isDone(step.id);
            const active = isRunning && idx === firstPendingIdx;
            return (
              <div
                key={step.id}
                className={`px-2.5 py-2 rounded-lg border text-xs flex items-center gap-1.5 transition-colors ${
                  done
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                    : active
                    ? 'border-primary/50 bg-primary/15 text-primary'
                    : 'border-border/60 bg-background/40 text-muted-foreground'
                }`}
              >
                {done ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : active ? (
                  <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                ) : (
                  <span className="w-3.5 h-3.5 rounded-full border border-current/40 shrink-0 text-[9px] flex items-center justify-center">
                    {idx + 1}
                  </span>
                )}
                <span className="truncate font-medium">{step.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={() => setShowRawLogs(!showRawLogs)}
        className="w-full px-4 py-2 border-t border-border/60 bg-secondary/20 text-[11px] font-mono text-muted-foreground hover:text-foreground flex items-center justify-between"
      >
        <span>Stream Execution Log ({logs.length} events)</span>
        {showRawLogs ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
      </button>

      {showRawLogs && (
        <div className="p-4 bg-[#060911] font-mono text-xs text-emerald-400 space-y-1 max-h-48 overflow-y-auto">
          {logs.map((log, i) => (
            <div key={i}>{log}</div>
          ))}
        </div>
      )}
    </div>
  );
}
