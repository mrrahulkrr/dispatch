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
    <header className="dx-rise mb-8">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0 max-w-2xl space-y-3">
          <p className="kicker">{kicker}</p>
          <h1 className="font-display text-[2.3rem] font-semibold leading-[1.0] tracking-[-0.035em] text-foreground text-balance sm:text-[2.85rem]">
            {title}
          </h1>
          {description && (
            <p className="text-[15px] leading-relaxed text-muted-foreground text-pretty">
              {description}
            </p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
      </div>
    </header>
  );
}
