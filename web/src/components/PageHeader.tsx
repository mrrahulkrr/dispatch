import type { ReactNode } from 'react';

export function PageHeader({
  kicker,
  title,
  description,
  actions,
}: {
  kicker: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-9 border-b border-border-strong pb-6">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0 space-y-2.5">
          <p className="kicker">{kicker}</p>
          <h1 className="font-serif text-[2.35rem] font-semibold leading-[0.95] tracking-[-0.02em] text-foreground text-balance sm:text-[3.1rem]">
            {title}
          </h1>
          {description && (
            <p className="max-w-2xl pt-1 text-sm leading-relaxed text-muted-foreground text-pretty">
              {description}
            </p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}
