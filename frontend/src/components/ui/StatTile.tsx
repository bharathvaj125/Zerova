import type { ReactNode } from "react";

export interface StatTileProps {
  label: ReactNode;
  value: ReactNode;
  supportingText?: ReactNode;
  icon?: ReactNode;
  className?: string;
}

export function StatTile({ label, value, supportingText, icon, className = "" }: StatTileProps) {
  return (
    <article className={`zv-card min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-muted">{label}</p>
          <div className="mt-2 break-words text-2xl font-semibold tracking-tight text-ink">{value}</div>
        </div>
        {icon && <div aria-hidden="true" className="shrink-0 rounded-lg bg-brand-light p-2 text-brand">{icon}</div>}
      </div>
      {supportingText && <p className="mt-2 text-sm text-muted">{supportingText}</p>}
    </article>
  );
}
