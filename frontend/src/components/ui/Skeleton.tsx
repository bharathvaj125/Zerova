import type { CSSProperties } from "react";

export interface SkeletonProps {
  variant?: "text" | "rectangular" | "circular";
  width?: string | number;
  height?: string | number;
  className?: string;
}

export function Skeleton({ variant = "text", width, height, className = "" }: SkeletonProps) {
  const shape = {
    text: "h-4 rounded",
    rectangular: "rounded-lg",
    circular: "rounded-full",
  }[variant];
  const style: CSSProperties = {
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
  };

  return (
    <span
      aria-hidden="true"
      className={`block animate-pulse bg-slate-200 ${shape} ${className}`}
      style={style}
    />
  );
}
