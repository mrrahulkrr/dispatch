'use client';

import { useState } from 'react';
import clsx from 'clsx';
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
    <section className="panel overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="panel-head w-full text-left transition-colors hover:text-foreground"
      >
        <span className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
          Filtered out ({docs.length} {docs.length === 1 ? 'doc' : 'docs'} rejected by pipeline)
        </span>
        {open ? (
          <ChevronUp className="w-4 h-4" aria-hidden="true" />
        ) : (
          <ChevronDown className="w-4 h-4" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div className="divide-y divide-border">
          {docs.map((doc, idx) => {
            const recovered = Boolean(recoveredIds[doc.id]);
            return (
              <div
                key={`${doc.id}-${idx}`}
                className="flex flex-col justify-between gap-3 px-4 py-3.5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="tag">{doc.drop_stage}</span>
                    {doc.similarity_score != null && (
                      <span className="tag tag-primary tabular-nums">
                        sim {doc.similarity_score.toFixed(3)}
                      </span>
                    )}
                    <span className="truncate text-[13px] font-medium text-foreground">
                      {doc.title}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">{doc.reason}</p>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  {doc.url && (
                    <a
                      href={doc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground hover:text-primary"
                    >
                      <ExternalLink className="w-3 h-3" /> Link
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={recovered || submittingId === doc.id}
                    onClick={() => handleRecover(doc)}
                    className={clsx(
                      'btn btn-sm border',
                      recovered
                        ? 'border-success/50 bg-success/10 text-success'
                        : 'border-primary/40 text-primary hover:bg-primary/10'
                    )}
                  >
                    {recovered ? (
                      <>
                        <Check className="w-3 h-3" /> Recovered
                      </>
                    ) : (
                      <>
                        <RotateCcw className="w-3 h-3" /> Recover false negative
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
