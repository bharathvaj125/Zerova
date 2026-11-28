import type { ReactNode } from "react";

export { Card } from "./Card";
export type { CardProps } from "./Card";
export { StatusBadge } from "./StatusBadge";
export type { StatusBadgeProps } from "./StatusBadge";
export { EvidenceBadge } from "./EvidenceBadge";
export type { EvidenceBadgeProps } from "./EvidenceBadge";
export { VerdictBadge } from "./VerdictBadge";
export type { VerdictBadgeProps } from "./VerdictBadge";
export { Gauge } from "./Gauge";
export type { GaugeProps } from "./Gauge";
export { ScoreDial } from "./ScoreDial";
export type { ScoreDialProps } from "./ScoreDial";
export { StatTile } from "./StatTile";
export type { StatTileProps } from "./StatTile";
export { Chip } from "./Chip";
export type { ChipProps } from "./Chip";
export { Stepper } from "./Stepper";
export type { StepperProps, StepperStep } from "./Stepper";
export { Tabs } from "./Tabs";
export type { TabsProps, TabItem } from "./Tabs";
export { Drawer } from "./Drawer";
export type { DrawerProps } from "./Drawer";
export { Tooltip } from "./Tooltip";
export type { TooltipProps } from "./Tooltip";
export { Skeleton } from "./Skeleton";
export type { SkeletonProps } from "./Skeleton";

export function PageHeader({ title, owner, children }: { title: string; owner: string; children?: ReactNode }) {
  return (
    <div className="mb-5">
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="text-sm text-muted">Owner: {owner}</p>
      {children}
    </div>
  );
}

/** Development helper: shows the raw API response. Remove once the page has real UI. */
export function DevJson({ data }: { data: unknown }) {
  return (
    <details className="mt-4 rounded-lg bg-gray-50 p-3 text-xs">
      <summary className="cursor-pointer text-muted">Raw API data (dev only)</summary>
      <pre className="mt-2 max-h-96 overflow-auto">{JSON.stringify(data, null, 2)}</pre>
    </details>
  );
}
