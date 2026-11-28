import type { ReactNode } from "react";

export interface ChipProps {
  children: ReactNode;
  onRemove?: () => void;
  removeLabel?: string;
  className?: string;
}

export function Chip({ children, onRemove, removeLabel = "Remove", className = "" }: ChipProps) {
  return (
    <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full border border-brand/20 bg-brand-light px-3 py-1 text-sm font-medium text-brand ${className}`}>
      <span className="truncate">{children}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`${removeLabel} ${typeof children === "string" ? children : "item"}`}
          className="-mr-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-brand hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand"
        >
          <span aria-hidden="true">×</span>
        </button>
      )}
    </span>
  );
}
