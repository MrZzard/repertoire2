import type { KeyboardEvent, ReactNode } from "react";
import { rovingIndex } from "../lib/util/keys";

export interface Tab<T> {
  id: T;
  label: ReactNode;
  className?: string;
  disabled?: boolean;
  title?: string;
}

/** Tabs with roving focus: Tab reaches the selected tab only, and the arrows, Home and End move to another tab and
 *  select it. `panelId` names the element the tabs show, which carries `role="tabpanel"`. */
export function TabList<T extends string | number>({
  label,
  tabs,
  selected,
  onSelect,
  className,
  tabClassName = "chip",
  panelId,
}: {
  label: string;
  tabs: readonly Tab<T>[];
  selected: T | null;
  onSelect: (id: T) => void;
  className?: string;
  /** Each tab's look; `on` is added to the selected one. */
  tabClassName?: string;
  panelId?: string;
}) {
  const current = tabs.findIndex((t) => t.id === selected);
  // With nothing selected, the first tab that can be chosen is the one Tab reaches.
  const reachable = current >= 0 ? current : tabs.findIndex((t) => !t.disabled);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const next = rovingIndex(
      e.key,
      reachable,
      tabs.map((t) => !t.disabled),
    );
    if (next === null) return;
    // A screen's own arrow keys (moves in a game) don't also step.
    e.preventDefault();
    e.stopPropagation();
    onSelect(tabs[next].id);
    e.currentTarget
      .querySelectorAll<HTMLElement>('[role="tab"]')
      [next]?.focus();
  };
  return (
    <div
      role="tablist"
      aria-label={label}
      className={className}
      onKeyDown={onKeyDown}
    >
      {tabs.map((t, i) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={t.id === selected}
          aria-controls={t.id === selected ? panelId : undefined}
          tabIndex={i === reachable ? 0 : -1}
          disabled={t.disabled}
          title={t.title}
          className={[tabClassName, t.className, t.id === selected && "on"]
            .filter(Boolean)
            .join(" ")}
          onClick={() => onSelect(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
