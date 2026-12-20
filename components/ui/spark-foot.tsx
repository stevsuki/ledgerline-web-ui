"use client";

import type { PointerEvent } from "react";

import { useColumnHover } from "@/components/ui/use-column-hover";
import { BG_TONE, cx } from "@/lib/tone";
import type { Sparkline, Tone } from "@/types/ledger";

const SPARK_STROKE: Readonly<Record<Tone, string>> = {
  text: "stroke-text",
  muted: "stroke-muted",
  income: "stroke-income",
  expense: "stroke-expense",
  warn: "stroke-warn",
  accent: "stroke-accent",
};

const SPARK_FILL: Readonly<Record<Tone, string>> = {
  text: "fill-text/10",
  muted: "fill-muted/10",
  income: "fill-income/10",
  expense: "fill-expense/10",
  warn: "fill-warn/10",
  accent: "fill-accent/10",
};

const TIP_WIDTH = 156;
/** Keeps the hover dot whole at either end of the line. */
const DOT_INSET = 4;

/** The month nearest the pointer: the points run edge to edge, evenly spaced. */
function nearestIndex(event: PointerEvent<HTMLDivElement>, count: number): number {
  const box = event.currentTarget.getBoundingClientRect();
  if (box.width === 0 || count < 2) {
    return count - 1;
  }
  const share = (event.clientX - box.left) / box.width;
  return Math.min(count - 1, Math.max(0, Math.round(share * (count - 1))));
}

/**
 * Six months running along the foot of a card. At rest it carries no figure of
 * its own; a pointer over it reads out the month beneath, so the line can be
 * checked rather than only seen. The figures are also its accessible name.
 */
export function SparkFoot({ spark }: { readonly spark: Sparkline }) {
  const hover = useColumnHover();
  const { points } = spark;
  const active = points[hover.index];

  const read = (event: PointerEvent<HTMLDivElement>) =>
    hover.show(nearestIndex(event, points.length));

  return (
    <div
      role="img"
      aria-label={points.map((point) => `${point.title}: ${point.value}`).join(", ")}
      className="relative mx-[calc(var(--stat-pad)*-1)] mt-auto h-[52px] cursor-crosshair touch-pan-y"
      onPointerMove={read}
      onPointerDown={read}
      onPointerLeave={hover.hide}
    >
      <div className="absolute inset-0 overflow-hidden rounded-b-[15px]">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="chart-reveal absolute inset-0 size-full"
        >
          <path d={spark.area} className={SPARK_FILL[spark.tone]} />
          <path
            d={spark.line}
            fill="none"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            className={SPARK_STROKE[spark.tone]}
          />
        </svg>
        <span
          className={cx(
            "spark-end transition-opacity",
            hover.isOpen && "opacity-0",
            BG_TONE[spark.tone],
          )}
          style={{ left: `${spark.endX}%`, top: `${spark.endY}%` }}
        />
      </div>

      {active ? (
        <>
          <span
            aria-hidden="true"
            className={cx(
              "spark-guide transition-opacity",
              hover.isOpen ? "opacity-100" : "opacity-0",
            )}
            style={{ left: `clamp(${DOT_INSET}px, ${active.x}%, calc(100% - ${DOT_INSET}px))` }}
          />
          <span
            aria-hidden="true"
            className={cx(
              "spark-dot transition-opacity",
              hover.isOpen ? "opacity-100" : "opacity-0",
              BG_TONE[spark.tone],
            )}
            style={{
              left: `clamp(${DOT_INSET}px, ${active.x}%, calc(100% - ${DOT_INSET}px))`,
              top: `${active.y}%`,
            }}
          />
          <div
            aria-hidden="true"
            className={cx("chart-tip spark-tip", hover.isOpen && "chart-tip-open")}
            style={{
              width: TIP_WIDTH,
              left: `clamp(8px, calc(${active.x}% - ${TIP_WIDTH / 2}px), calc(100% - ${TIP_WIDTH + 8}px))`,
            }}
          >
            <p className="text-muted text-[11px]">{active.title}</p>
            <p className="text-note font-semibold tabular-nums">{active.value}</p>
          </div>
        </>
      ) : null}
    </div>
  );
}
