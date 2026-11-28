import { useId, useState, type KeyboardEvent, type ReactNode } from "react";

export interface TabItem {
  id: string;
  label: ReactNode;
  content: ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  tabs: TabItem[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  ariaLabel?: string;
  className?: string;
}

export function Tabs({ tabs, value, defaultValue, onValueChange, ariaLabel = "Content", className = "" }: TabsProps) {
  const id = useId();
  const firstEnabled = tabs.find((tab) => !tab.disabled)?.id ?? "";
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue ?? firstEnabled);
  const selected = value ?? uncontrolledValue;
  const activeTab = tabs.find((tab) => tab.id === selected && !tab.disabled) ?? tabs.find((tab) => !tab.disabled);

  const selectTab = (nextValue: string) => {
    if (value === undefined) setUncontrolledValue(nextValue);
    onValueChange?.(nextValue);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>, currentIndex: number) => {
    const enabledTabs = tabs.map((tab, index) => ({ tab, index })).filter(({ tab }) => !tab.disabled);
    const position = enabledTabs.findIndex(({ index }) => index === currentIndex);
    if (position < 0 || enabledTabs.length === 0) return;

    let nextPosition: number | undefined;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") nextPosition = (position + 1) % enabledTabs.length;
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") nextPosition = (position - 1 + enabledTabs.length) % enabledTabs.length;
    if (event.key === "Home") nextPosition = 0;
    if (event.key === "End") nextPosition = enabledTabs.length - 1;
    if (nextPosition === undefined) return;

    event.preventDefault();
    const next = enabledTabs[nextPosition];
    selectTab(next.tab.id);
    document.getElementById(`${id}-tab-${next.index}`)?.focus();
  };

  return (
    <div className={className}>
      <div className="flex max-w-full gap-1 overflow-x-auto border-b border-slate-200" role="tablist" aria-label={ariaLabel} onKeyDown={(event) => {
        const target = event.target as HTMLElement;
        const index = Number(target.dataset.tabIndex);
        if (Number.isInteger(index)) handleKeyDown(event, index);
      }}>
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            id={`${id}-tab-${index}`}
            data-tab-index={index}
            type="button"
            role="tab"
            aria-selected={activeTab?.id === tab.id}
            aria-controls={`${id}-panel-${index}`}
            tabIndex={activeTab?.id === tab.id ? 0 : -1}
            disabled={tab.disabled}
            onClick={() => selectTab(tab.id)}
            className={`shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50 ${
              activeTab?.id === tab.id ? "border-brand text-brand" : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab, index) => (
        <div
          key={tab.id}
          id={`${id}-panel-${index}`}
          role="tabpanel"
          aria-labelledby={`${id}-tab-${index}`}
          hidden={activeTab?.id !== tab.id}
          tabIndex={0}
          className="pt-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          {tab.content}
        </div>
      ))}
    </div>
  );
}
