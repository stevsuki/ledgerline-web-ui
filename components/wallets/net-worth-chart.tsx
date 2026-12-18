"use client";

import {
  ChartTooltip,
  ChartTooltipRow,
  ColumnBand,
} from "@/components/ui/chart-tooltip";
import { PlotLine } from "@/components/ui/plot-line";
import { useColumnHover } from "@/components/ui/use-column-hover";
import type { NetWorthColumn, NetWorthTick } from "@/lib/data/net-worth";
import type { Translate } from "@/lib/i18n/translate";
import { useT } from "@/lib/i18n/client";

const FULL_PERCENT = 100;

function describe(t: Translate, column: NetWorthColumn): string {
  return t("{title}: net worth {net}, held {assets}, owed {debts}", { title: column.title, net: column.net, assets: column.assets, debts: column.debts });
}

/** Net worth by month end: one line, read out a month at a time. */
export function NetWorthChart({
  columns,
  ticks,
  zeroShare,
}: {
  readonly columns: readonly NetWorthColumn[];
  readonly ticks: readonly NetWorthTick[];
  readonly zeroShare: number;
}) {
  const t = useT();
  const hover = useColumnHover();
  const active = columns[hover.index];

  return (
    <div className="flex h-[252px]">
      <div aria-hidden="true" className="chart-axis">
        {ticks.map((tick) => (
          <span key={tick.id} style={{ bottom: `${tick.share * FULL_PERCENT}%` }}>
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
            <span
              key={tick.id}
              style={{ bottom: `${tick.share * FULL_PERCENT}%` }}
            />
          ))}
        </div>
        <ColumnBand
          index={hover.index}
          count={columns.length}
          isOpen={hover.isOpen}
        />

        <div className="pointer-events-none absolute inset-x-0 top-0 bottom-7">
          <PlotLine
            isFilled
            color="var(--color-accent)"
            strokeClass="stroke-accent"
            fillClass="bg-accent"
            floor={FULL_PERCENT - zeroShare * FULL_PERCENT}
            activeIndex={hover.isOpen ? hover.index : -1}
            points={columns.map((column, index) => ({
              id: column.id,
              index,
              x: ((index + 0.5) / columns.length) * FULL_PERCENT,
              y: FULL_PERCENT - column.share * FULL_PERCENT,
            }))}
          />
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
            <ChartTooltipRow
              label={t("Held")}
              value={active.assets}
              keyClass="bg-income"
            />
            <ChartTooltipRow
              label={t("Owed")}
              value={active.debts}
              keyClass="bg-expense"
            />
            <p className="border-divider text-note mt-1.5 flex justify-between gap-2 border-t pt-1.5">
              <span className="text-muted">{t("Net worth")}</span>
              <span className="font-semibold tabular-nums">{active.net}</span>
            </p>
          </ChartTooltip>
        ) : null}
      </div>
    </div>
  );
}
