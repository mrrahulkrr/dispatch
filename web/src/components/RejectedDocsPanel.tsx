'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, Filter, RotateCcw, Check } from 'lucide-react';
import { recoverRejectedDoc, type RejectedDoc } from '@/lib/api';

export function RejectedDocsPanel({
  docs,
  digestId,
  watchTopic,
  sectionSlug,
}: {
  docs?: RejectedDoc[];
  digestId?: string;
  watchTopic: string;
  sectionSlug: string;
}) {
  const [open, setOpen] = useState(false);
  const [recoveredIds, setRecoveredIds] = useState<Record<string, boolean>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  if (!docs || docs.length === 0) return null;

  const handleRecover = async (doc: RejectedDoc) => {
    setSubmittingId(doc.id);
    try {
      await recoverRejectedDoc(digestId || 'live', {
        doc_id: doc.id,
        title: doc.title,
        source_url: doc.url,
        watch_topic: watchTopic,
        section_slug: sectionSlug,
        doc_snippet: doc.reason,
        similarity_score: doc.similarity_score,
      });
      setRecoveredIds((prev) => ({ ...prev, [doc.id]: true }));
    } catch (err) {
      console.error('Failed to recover doc:', err);
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div className="glass-panel rounded-xl border border-border/60 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full px-4 py-3 flex items-center justify-between text-xs text-muted-foreground hover:text-foreground hover:bg-secondary/20 transition-colors"
      >
        <span className="flex items-center gap-2 font-medium">
          <Filter className="w-3.5 h-3.5 text-primary" />
          Filtered Out ({docs.length} {docs.length === 1 ? 'doc' : 'docs'} rejected by pipeline)
        </span>
        {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>

      {open && (
        <div className="p-4 pt-2 space-y-2.5 border-t border-border/50">
          {docs.map((doc, idx) => {
            const recovered = Boolean(recoveredIds[doc.id]);
            return (
              <div
                key={`${doc.id}-${idx}`}
                className="p-3 rounded-lg bg-secondary/15 border border-border/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-secondary text-muted-foreground">
                      {doc.drop_stage}
                    </span>
                    {doc.similarity_score != null && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                        sim: {doc.similarity_score.toFixed(3)}
                      </span>
                    )}
                    <span className="text-xs font-medium text-foreground truncate">{doc.title}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">{doc.reason}</p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {doc.url && (
                    <a
                      href={doc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] text-muted-foreground hover:text-primary inline-flex items-center gap-1"
                    >
                      <ExternalLink className="w-3 h-3" /> Link
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={recovered || submittingId === doc.id}
                    onClick={() => handleRecover(doc)}
                    className={`text-[11px] inline-flex items-center gap-1 px-2.5 py-1 rounded border transition-colors ${
                      recovered
                        ? 'border-green-500/40 bg-green-500/10 text-green-400'
                        : 'border-primary/30 text-primary hover:bg-primary/10'
                    }`}
                  >
                    {recovered ? (
                      <>
                        <Check className="w-3 h-3" /> Recovered
                      </>
                    ) : (
                      <>
                        <RotateCcw className="w-3 h-3" /> Recover False Negative
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
