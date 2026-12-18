import { useId } from "react";

import { smoothAreaPath, smoothPath, type PlotPoint } from "@/lib/curve";
import { cx } from "@/lib/tone";

const FULL_PERCENT = 100;

export type PeriodPoint = PlotPoint & {
  readonly id: string;
  /** The column it stands over. */
  readonly index: number;
};

/**
 * One curve over a row of columns, in percentages of the plot. The SVG is
 * stretched to the plot, so its stroke is told not to scale with it, and the
 * points are not in it at all: a circle in a stretched viewBox is an ellipse,
 * so each is a dot positioned by the same percentages.
 */
export function PlotLine({
  points,
  activeIndex,
  color,
  strokeClass,
  fillClass,
  isFilled,
  floor = FULL_PERCENT,
}: {
  readonly points: readonly PeriodPoint[];
  readonly activeIndex: number;
  /** For the wash, where a gradient stop cannot take a class. */
  readonly color: string;
  readonly strokeClass: string;
  readonly fillClass: string;
  readonly isFilled: boolean;
  /** Where the wash ends, down from the top: the zero line. */
  readonly floor?: number;
}) {
  const washId = useId();
  const last = points[points.length - 1];

  return (
    <div className="absolute inset-0">
      <svg
        viewBox={`0 0 ${FULL_PERCENT} ${FULL_PERCENT}`}
        preserveAspectRatio="none"
        className="chart-reveal absolute inset-0 size-full"
        aria-hidden="true"
      >
        {isFilled ? (
          <>
            <defs>
              <linearGradient id={washId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={color} stopOpacity={0.3} />
                <stop offset="1" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <path d={smoothAreaPath(points, floor)} fill={`url(#${washId})`} />
          </>
        ) : null}
        <path
          d={smoothPath(points)}
          fill="none"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          className={strokeClass}
        />
      </svg>

      <div className="stagger">
        {points.map((point) => (
          <span
            key={point.id}
            className={cx(
              "chart-dot",
              fillClass,
              point.index === activeIndex && "chart-dot-on",
              point === last && "chart-dot-now",
            )}
            style={{ left: `${point.x}%`, top: `${point.y}%` }}
          />
        ))}
      </div>
    </div>
  );
}
