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
          <Filter className="h-4 w-4 text-primary" aria-hidden="true" />
          Also scanned — left out of this brief ({docs.length})
        </span>
        {open ? (
          <ChevronUp className="h-4 w-4" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div>
          <p className="px-5 pt-4 text-[13.5px] leading-relaxed text-muted-foreground">
            Dispatch read these too. They didn&apos;t look relevant enough to include — if one was
            a miss, bring it back and it will help tune what you see next time.
          </p>
          <div className="divide-y divide-border pt-2">
            {docs.map((doc, idx) => {
              const recovered = Boolean(recoveredIds[doc.id]);
              return (
                <div
                  key={`${doc.id}-${idx}`}
                  className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tag">{doc.drop_stage.replace(/_/g, ' ')}</span>
                      <span className="text-[13.5px] font-semibold text-foreground">
                        {doc.title}
                      </span>
                    </div>
                    <p className="text-[13px] leading-relaxed text-muted-foreground">
                      {doc.reason}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {doc.url && (
                      <a
                        href={doc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="link-quiet"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> View
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={recovered || submittingId === doc.id}
                      onClick={() => handleRecover(doc)}
                      className={clsx(
                        'btn btn-sm',
                        recovered
                          ? 'border-transparent bg-primary text-primary-foreground'
                          : 'btn-outline'
                      )}
                    >
                      {recovered ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" /> Added back
                        </>
                      ) : (
                        <>
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Bring it back
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
