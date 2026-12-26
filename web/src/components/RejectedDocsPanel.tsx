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
          <Filter className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          Culled ({docs.length} {docs.length === 1 ? 'document' : 'documents'} set aside by the
          pipeline)
        </span>
        {open ? (
          <ChevronUp className="h-4 w-4" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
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
                    <span className="tag tag-danger">{doc.drop_stage}</span>
                    {doc.similarity_score != null && (
                      <span className="tag tabular-nums">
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
                      <ExternalLink className="h-3 w-3" aria-hidden="true" /> Link
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={recovered || submittingId === doc.id}
                    onClick={() => handleRecover(doc)}
                    className={clsx(
                      'btn btn-sm border',
                      recovered
                        ? 'border-transparent bg-mark text-mark-foreground'
                        : 'border-foreground/35 text-foreground hover:border-transparent hover:bg-mark hover:text-mark-foreground'
                    )}
                  >
                    {recovered ? (
                      <>
                        <Check className="h-3 w-3" aria-hidden="true" /> Recovered
                      </>
                    ) : (
                      <>
                        <RotateCcw className="h-3 w-3" aria-hidden="true" /> Recover false negative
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
