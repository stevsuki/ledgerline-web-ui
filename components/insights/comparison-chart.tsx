"use client";

import { useState } from "react";

import {
  ChartTooltip,
  ChartTooltipRow,
  ColumnBand,
} from "@/components/ui/chart-tooltip";
import { useColumnHover } from "@/components/ui/use-column-hover";
import type {
  CompareColumn,
  CompareLegendEntry,
  CompareTick,
} from "@/lib/data/insights";
import { cx, paintClass, paintStyle } from "@/lib/tone";
import type { Translate } from "@/lib/i18n/translate";
import { useT } from "@/lib/i18n/client";

function describe(t: Translate, column: CompareColumn): string {
  const parts = column.parts.map((part) => `${part.label} ${part.value}`);
  return t("{title}: {parts}, together {total}", { title: column.title, parts: parts.join(", "), total: column.total });
}

/**
 * Six months of the top categories, stacked. A column reads its month out; a
 * name in the key follows one category across all six.
 */
export function ComparisonChart({
  columns,
  ticks,
  legend,
}: {
  readonly columns: readonly CompareColumn[];
  readonly ticks: readonly CompareTick[];
  readonly legend: readonly CompareLegendEntry[];
}) {
  const t = useT();
  const hover = useColumnHover();
  const [followed, setFollowed] = useState<string | null>(null);
  const active = columns[hover.index];

  return (
    <>
      <div className="panel-pad flex min-h-[300px] flex-1">
        <div aria-hidden="true" className="chart-axis">
          {ticks.map((tick) => (
            <span key={tick.id} style={{ bottom: tick.bottom }}>
              {tick.label}
            </span>
          ))}
        </div>

        <div
          className="relative min-w-0 flex-1"
          onPointerLeave={hover.hide}
          onBlur={hover.hide}
        >
          <div aria-hidden="true" className="chart-grid">
            {ticks.map((tick) => (
              <span key={tick.id} style={{ bottom: tick.bottom }} />
            ))}
          </div>
          <ColumnBand
            index={hover.index}
            count={columns.length}
            isOpen={hover.isOpen}
          />

          <div className="stagger pointer-events-none absolute inset-x-0 top-0 bottom-7 flex">
            {columns.map((column, index) => (
              <div
                key={column.id}
                className={cx(
                  "chart-mark flex h-full min-w-0 flex-1 justify-center",
                  hover.isOpen && hover.index !== index && "mark-dimmed",
                )}
              >
                <StackedColumn column={column} followed={followed} />
              </div>
            ))}
          </div>

          <div className="absolute inset-0 flex">
            {columns.map((column, index) => (
              <button
                key={column.id}
                type="button"
                aria-label={describe(t, column)}
                onPointerEnter={() => hover.show(index)}
                onFocus={() => hover.show(index)}
                className="chart-column"
              >
                <span>{column.label}</span>
              </button>
            ))}
          </div>

          {active ? (
            <ChartTooltip
              index={hover.index}
              count={columns.length}
              isOpen={hover.isOpen}
              title={active.title}
            >
              {active.parts.map((part) => (
                <ChartTooltipRow
                  key={part.id}
                  label={part.label}
                  value={part.value}
                  keyClass={paintClass(part.color)}
                  keyStyle={paintStyle(part.color)}
                />
              ))}
              <p className="border-divider text-note mt-1.5 flex justify-between gap-2 border-t pt-1.5">
                <span className="text-muted">{t("Together")}</span>
                <span className="font-semibold tabular-nums">
                  {active.total}
                </span>
              </p>
            </ChartTooltip>
          ) : null}
        </div>
      </div>

      <div
        role="group"
        aria-label={t("Follow one category")}
        className="panel-foot flex-wrap gap-1.5"
      >
        {legend.map((entry) => (
          <button
            key={entry.id}
            type="button"
            aria-pressed={followed === entry.id}
            onClick={() => setFollowed(followed === entry.id ? null : entry.id)}
            className="series-follow"
          >
            <span
              aria-hidden="true"
              className={cx(
                "glass-fill size-2.5 flex-none rounded-[3px]",
                paintClass(entry.color),
              )}
              style={paintStyle(entry.color)}
            />
            {entry.label}
          </button>
        ))}
      </div>
    </>
  );
}

/** Largest category at the foot, so the one that matters most shares a baseline. */
function StackedColumn({
  column,
  followed,
}: {
  readonly column: CompareColumn;
  readonly followed: string | null;
}) {
  return (
    <div className="chart-stack">
      {column.parts
        .filter((part) => !part.isNone)
        .map((part) => (
          <span
            key={part.id}
            className={cx(
              "chart-mark",
              followed !== null &&
                followed !== part.categoryId &&
                "mark-dimmed",
            )}
            style={{ height: part.height }}
          >
            <span
              className={cx("glass-fill", paintClass(part.color))}
              style={paintStyle(part.color)}
            />
          </span>
        ))}
    </div>
  );
}
