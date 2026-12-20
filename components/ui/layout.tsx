import type { CSSProperties, ReactNode } from "react";

import { cx } from "@/lib/tone";

/** The two layout rules every screen follows: a stacked column, and a collapsing split. */

/** Centring is the artboard's one omission worth correcting. */
export function ScreenStack({
  children,
  gap = 24,
}: {
  readonly children: ReactNode;
  readonly gap?: number;
}) {
  return (
    <div
      className="screen-stack animate-fade mx-auto flex w-full max-w-[var(--screen-max)] flex-col"
      style={{ gap }}
    >
      {children}
    </div>
  );
}

const SPLIT_ALIGN = {
  start: "items-start",
  stretch: "items-stretch",
} as const;

export function SplitGrid({
  children,
  minWidth = 340,
  ratio = 1.4,
  gap = 24,
  align = "start",
  className,
}: {
  readonly children: ReactNode;
  readonly minWidth?: number;
  readonly ratio?: number;
  readonly gap?: number;
  /**
   * `start` lets a form sit beside a list at its own height; `stretch` gives
   * two peers — the dashboard's paired widgets — one shared bottom edge.
   */
  readonly align?: keyof typeof SPLIT_ALIGN;
  readonly className?: string;
}) {
  return (
    <div
      className={cx("stagger grid", SPLIT_ALIGN[align], className)}
      style={{
        gap,
        gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${minWidth}px), ${ratio}fr))`,
      }}
    >
      {children}
    </div>
  );
}

/**
 * Wide tables scroll inside their panel rather than pushing the page sideways.
 * Below `md` there is nothing to scroll: each table folds its own rows there.
 */
export function TableScroll({
  children,
  minWidth,
}: {
  readonly children: ReactNode;
  readonly minWidth: number;
}) {
  return (
    <div className="overflow-x-auto">
      <div
        className="md:min-w-[var(--table-min)]"
        style={{ "--table-min": `${minWidth}px` } as CSSProperties}
      >
        {children}
      </div>
    </div>
  );
}

/** A grid that fills with equal cards rather than splitting into columns. */
export function CardGrid({
  children,
  minWidth = 280,
  gap = 14,
}: {
  readonly children: ReactNode;
  readonly minWidth?: number;
  readonly gap?: number;
}) {
  return (
    <div
      className="stagger grid"
      style={{
        gap,
        gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${minWidth}px), 1fr))`,
      }}
    >
      {children}
    </div>
  );
}

/** The two-up field layout the editor panels share — wallets, goals, settings. */
export function FieldGrid({
  children,
  minWidth = 180,
  className,
}: {
  readonly children: ReactNode;
  readonly minWidth?: number;
  readonly className?: string;
}) {
  return (
    <div
      className={cx("grid gap-3", className)}
      style={{
        gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${minWidth}px), 1fr))`,
      }}
    >
      {children}
    </div>
  );
}
