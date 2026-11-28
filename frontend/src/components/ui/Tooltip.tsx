import { useId, type ReactNode } from "react";

export interface TooltipProps {
  content: ReactNode;
  children: ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  className?: string;
}

const SIDE_STYLES = {
  top: "bottom-full left-1/2 mb-2 -translate-x-1/2",
  bottom: "left-1/2 top-full mt-2 -translate-x-1/2",
  left: "right-full top-1/2 mr-2 -translate-y-1/2",
  right: "left-full top-1/2 ml-2 -translate-y-1/2",
} as const;

export function Tooltip({ content, children, side = "top", className = "" }: TooltipProps) {
  const tooltipId = useId();
  return (
    <span className={`group relative inline-flex max-w-full ${className}`} tabIndex={0} aria-describedby={tooltipId}>
      {children}
      <span
        id={tooltipId}
        role="tooltip"
        className={`invisible absolute z-50 w-max max-w-[min(18rem,calc(100vw-2rem))] rounded-md bg-ink px-2.5 py-1.5 text-xs font-medium leading-relaxed text-white opacity-0 shadow-lg transition-opacity group-hover:visible group-hover:opacity-100 group-focus-visible:visible group-focus-visible:opacity-100 ${SIDE_STYLES[side]}`}
      >
        {content}
      </span>
    </span>
  );
}
