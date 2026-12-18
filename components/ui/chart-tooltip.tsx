import type { CSSProperties, ReactNode } from "react";

import { cx } from "@/lib/tone";

/**
 * The card that reads a period out, shared by every chart with columns. It is
 * always in the page and only fades, so moving along the plot slides one card
 * rather than mounting a new one per column.
 */

const TIP_WIDTH = 188;
const TIP_GAP = 10;
const FULL_PERCENT = 100;

/** Beside the column rather than over it, on whichever side has the room. */
function leftOf(index: number, count: number): string {
  if (index + 1 <= count / 2) {
    const edge = ((index + 1) / count) * FULL_PERCENT;
    return `min(calc(${edge}% + ${TIP_GAP}px), calc(100% - ${TIP_WIDTH}px))`;
  }
  const edge = (index / count) * FULL_PERCENT;
  return `max(0px, calc(${edge}% - ${TIP_WIDTH + TIP_GAP}px))`;
}

export function ChartTooltip({
  index,
  count,
  isOpen,
  title,
  children,
}: {
  readonly index: number;
  readonly count: number;
  readonly isOpen: boolean;
  readonly title: string;
  readonly children: ReactNode;
}) {
  return (
    // Every column is a button that says the same figures, so this stays visual.
    <div
      aria-hidden="true"
      className={cx("chart-tip", isOpen && "chart-tip-open")}
      style={{ left: leftOf(index, count), width: TIP_WIDTH }}
    >
      <p className="text-muted mb-1.5 text-[11px]">{title}</p>
      {children}
    </div>
  );
}

/** A short stroke of the series' colour, its name, and the figure. */
export function ChartTooltipRow({
  label,
  value,
  keyClass,
  keyStyle,
}: {
  readonly label: string;
  readonly value: string;
  readonly keyClass?: string;
  readonly keyStyle?: CSSProperties;
}) {
  return (
    <p className="text-note flex items-center gap-2 leading-[1.7]">
      <span
        className={cx("h-[3px] w-2.5 flex-none rounded-full", keyClass)}
        style={keyStyle}
      />
      <span className="text-muted min-w-0 flex-1 truncate">{label}</span>
      <span className="font-semibold tabular-nums">{value}</span>
    </p>
  );
}

/** The lit band behind the column being read; it glides from one to the next. */
export function ColumnBand({
  index,
  count,
  isOpen,
}: {
  readonly index: number;
  readonly count: number;
  readonly isOpen: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={cx("chart-band", isOpen && "chart-band-open")}
      style={{
        width: `${FULL_PERCENT / count}%`,
        transform: `translateX(${index * FULL_PERCENT}%)`,
      }}
    />
  );
}
