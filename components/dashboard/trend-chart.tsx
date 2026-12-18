"use client";

import { useState, type ReactNode } from "react";

import {
  ChartKindSwitch,
  useChartKind,
} from "@/components/dashboard/chart-kind-switch";
import {
  ChartTooltip,
  ChartTooltipRow,
  ColumnBand,
} from "@/components/ui/chart-tooltip";
import { PlotLine, type PeriodPoint } from "@/components/ui/plot-line";
import { LegendItem, LegendList } from "@/components/ui/primitives";
import { useColumnHover } from "@/components/ui/use-column-hover";
import type { TrendBar, TrendData, TrendTick } from "@/lib/data/analytics";
import { TREND_CHARTS, type TrendChartKind } from "@/lib/dashboard-layout";
import { MINUS_SIGN } from "@/lib/format";
import { cx } from "@/lib/tone";
import type { Translate } from "@/lib/i18n/translate";
import { useT } from "@/lib/i18n/client";

const FULL_PERCENT = 100;
const HALF_PERCENT = 50;

type SeriesId = "income" | "expense";

type Series = {
  readonly id: SeriesId;
  readonly label: string;
  readonly fillClass: string;
  readonly strokeClass: string;
  /** For the wash under an area, where a gradient stop cannot take a class. */
  readonly color: string;
  readonly shareOf: (bar: TrendBar) => number;
};

const SERIES: readonly Series[] = [
  {
    id: "income",
    label: "Income",
    fillClass: "bg-income",
    strokeClass: "stroke-income",
    color: "var(--color-income)",
    shareOf: (bar) => bar.incomeShare,
  },
  {
    id: "expense",
    label: "Expense",
    fillClass: "bg-expense",
    strokeClass: "stroke-expense",
    color: "var(--color-expense)",
    shareOf: (bar) => bar.expenseShare,
  },
];

/** The two forms measured from a line across the middle rather than the floor. */
const IS_SPLIT: Readonly<Record<TrendChartKind, boolean>> = {
  area: false,
  bars: false,
  line: false,
  mirror: true,
  net: true,
};

/**
 * Income against expense, in the form its reader chose. Every share comes from
 * the server; the form only decides what is drawn from them.
 *
 * Whatever the form, the plot is the same row of columns — one per period, each
 * a button that reads its figures out — so the tooltip, the band and the labels
 * never move when the form does, and a keyboard or a thumb gets what a pointer
 * does. The marks are laid under those columns rather than inside them.
 */
export function TrendChart({
  data,
  kind: saved,
}: {
  readonly data: TrendData;
  readonly kind: TrendChartKind;
}) {
  const t = useT();
  const [kind, chooseKind] = useChartKind("trend", saved);
  const [hidden, setHidden] = useState<SeriesId | null>(null);
  const hover = useColumnHover();

  const { bars } = data;
  const active = bars[hover.index];
  const isNet = kind === "net";
  const ticks = isNet ? data.netTicks : data.ticks;
  const shown = SERIES.filter((series) => series.id !== hidden);

  return (
    <>
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        {isNet ? (
          <LegendList>
            <LegendItem label={t("Kept")} fillClass="bg-income" />
            <LegendItem label={t("Overspent")} fillClass="bg-expense" />
          </LegendList>
        ) : (
          <SeriesToggles hidden={hidden} onToggle={setHidden} />
        )}
        <ChartKindSwitch
          kinds={TREND_CHARTS}
          kind={kind}
          onChoose={chooseKind}
          label={t("Income vs expense chart")}
        />
      </div>

      <div className="mt-5 flex h-[252px]">
        <Axis ticks={ticks} kind={kind} />
        <div
          className="relative min-w-0 flex-1"
          onPointerLeave={hover.hide}
          onBlur={hover.hide}
        >
          <Gridlines ticks={ticks} kind={kind} />
          <ColumnBand
            index={hover.index}
            count={bars.length}
            isOpen={hover.isOpen}
          />
          {/* Keyed by form, so each one makes its own entrance. */}
          <div
            key={kind}
            className="pointer-events-none absolute inset-x-0 top-0 bottom-7"
          >
            <Marks kind={kind} bars={bars} shown={shown} hover={hover} />
          </div>

          <div className="absolute inset-0 flex">
            {bars.map((bar, index) => (
              <button
                key={bar.id}
                type="button"
                aria-label={describe(t, bar)}
                onPointerEnter={() => hover.show(index)}
                onFocus={() => hover.show(index)}
                className="chart-column"
              >
                <span className={cx(bar.isAhead && "opacity-50")}>
                  {bar.label}
                </span>
              </button>
            ))}
          </div>

          {active ? (
            <ChartTooltip
              index={hover.index}
              count={bars.length}
              isOpen={hover.isOpen}
              title={active.title}
            >
              <TooltipBody bar={active} />
            </ChartTooltip>
          ) : null}
        </div>
      </div>
    </>
  );
}

function describe(t: Translate, bar: TrendBar): string {
  return bar.isAhead
    ? t("{title}: not started yet", { title: bar.title })
    : t("{title}: income {incomeLabel}, expense {expenseLabel}, net {netLabel}", { title: bar.title, incomeLabel: bar.incomeLabel, expenseLabel: bar.expenseLabel, netLabel: bar.netLabel });
}

function TooltipBody({ bar }: { readonly bar: TrendBar }) {
  const t = useT();
  if (bar.isAhead) {
    return <p className="text-note">{t("Not started yet")}</p>;
  }
  return (
    <>
      <ChartTooltipRow
        label={t("Income")}
        value={bar.incomeLabel}
        keyClass="bg-income"
      />
      <ChartTooltipRow
        label={t("Expense")}
        value={bar.expenseLabel}
        keyClass="bg-expense"
      />
      <p className="border-divider text-note mt-1.5 flex justify-between gap-2 border-t pt-1.5">
        <span className="text-muted">{t("Net")}</span>
        <span className="font-semibold tabular-nums">{bar.netLabel}</span>
      </p>
    </>
  );
}

/* ── the legend ────────────────────────────────────────────────────────── */

/** The key, where each name also takes its series off the plot and back. */
function SeriesToggles({
  hidden,
  onToggle,
}: {
  readonly hidden: SeriesId | null;
  readonly onToggle: (next: SeriesId | null) => void;
}) {
  const t = useT();
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("Series shown")}>
      {SERIES.map((series) => {
        const isHidden = hidden === series.id;
        return (
          <button
            key={series.id}
            type="button"
            aria-pressed={!isHidden}
            className="series-toggle"
            onClick={() => onToggle(isHidden ? null : series.id)}
          >
            <span
              aria-hidden="true"
              className={cx(
                "glass-fill size-2.5 flex-none rounded-[3px]",
                series.fillClass,
              )}
            />
            {t(series.label)}
          </button>
        );
      })}
    </div>
  );
}

/* ── the axis ──────────────────────────────────────────────────────────── */

type PlacedTick = {
  readonly id: string;
  readonly label: string;
  readonly bottom: number;
};

/**
 * Where each gridline runs. A split plot is two half-height axes back to back,
 * so it keeps only zero and the top of each: every step of both is a ladder.
 */
function placeTicks(
  ticks: readonly TrendTick[],
  kind: TrendChartKind,
): readonly PlacedTick[] {
  if (!IS_SPLIT[kind]) {
    return ticks.map((tick) => ({
      id: tick.id,
      label: tick.label,
      bottom: tick.share * FULL_PERCENT,
    }));
  }
  const zero = ticks[0];
  const top = ticks[ticks.length - 1];
  if (!zero || !top) {
    return [];
  }
  return [
    {
      id: "floor",
      label: kind === "net" ? `${MINUS_SIGN}${top.label}` : top.label,
      bottom: 0,
    },
    { id: "zero", label: zero.label, bottom: HALF_PERCENT },
    { id: "top", label: top.label, bottom: FULL_PERCENT },
  ];
}

type AxisProps = {
  readonly ticks: readonly TrendTick[];
  readonly kind: TrendChartKind;
};

function Axis({ ticks, kind }: AxisProps) {
  return (
    <div aria-hidden="true" className="chart-axis">
      {placeTicks(ticks, kind).map((tick) => (
        <span key={tick.id} style={{ bottom: `${tick.bottom}%` }}>
          {tick.label}
        </span>
      ))}
    </div>
  );
}

function Gridlines({ ticks, kind }: AxisProps) {
  return (
    <div aria-hidden="true" className="chart-grid">
      {placeTicks(ticks, kind).map((tick) => (
        <span key={tick.id} style={{ bottom: `${tick.bottom}%` }} />
      ))}
    </div>
  );
}

/* ── the marks ─────────────────────────────────────────────────────────── */

type MarkProps = {
  readonly bars: readonly TrendBar[];
  readonly shown: readonly Series[];
  readonly hover: { readonly index: number; readonly isOpen: boolean };
};

function Marks({
  kind,
  ...marks
}: MarkProps & { readonly kind: TrendChartKind }) {
  if (kind === "area" || kind === "line") {
    return <TrendLines {...marks} isFilled={kind === "area"} />;
  }
  return <Columns {...marks} draw={DRAW_BY_KIND[kind]} />;
}

type DrawColumn = (bar: TrendBar, shown: readonly Series[]) => ReactNode;

function isShown(shown: readonly Series[], id: SeriesId): boolean {
  return shown.some((series) => series.id === id);
}

const DRAW_BY_KIND: Readonly<
  Record<Exclude<TrendChartKind, "area" | "line">, DrawColumn>
> = {
  bars: (bar, shown) => (
    <div className="flex h-full items-end justify-center gap-[3px]">
      {shown.map((series) => (
        <Bar
          key={series.id}
          share={series.shareOf(bar)}
          fillClass={series.fillClass}
        />
      ))}
    </div>
  ),
  mirror: (bar, shown) => (
    <SplitColumn
      above={
        <Bar
          share={isShown(shown, "income") ? bar.incomeShare : 0}
          fillClass="bg-income"
        />
      }
      below={
        <Bar
          isDown
          share={isShown(shown, "expense") ? bar.expenseShare : 0}
          fillClass="bg-expense"
        />
      }
    />
  ),
  net: (bar) => (
    <SplitColumn
      above={<Bar share={bar.netShare} fillClass="bg-income" />}
      below={<Bar isDown share={-bar.netShare} fillClass="bg-expense" />}
    />
  ),
};

function Columns({
  bars,
  shown,
  hover,
  draw,
}: MarkProps & { readonly draw: DrawColumn }) {
  return (
    <div className="stagger flex h-full">
      {bars.map((bar, index) => (
        <div
          key={bar.id}
          className={cx(
            "chart-mark h-full min-w-0 flex-1 px-1",
            hover.isOpen && hover.index !== index && "mark-dimmed",
          )}
        >
          {draw(bar, shown)}
        </div>
      ))}
    </div>
  );
}

/** A column cut at the middle: what is above the zero line, and what is below. */
function SplitColumn({
  above,
  below,
}: {
  readonly above: ReactNode;
  readonly below: ReactNode;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex min-h-0 flex-1 items-end justify-center">{above}</div>
      <div className="flex min-h-0 flex-1 items-start justify-center">
        {below}
      </div>
    </div>
  );
}

/** One bar. The round end is the one away from the line it is measured from. */
function Bar({
  share,
  fillClass,
  isDown = false,
}: {
  readonly share: number;
  readonly fillClass: string;
  readonly isDown?: boolean;
}) {
  if (share <= 0) {
    return null;
  }
  return (
    <div
      className={cx(
        "chart-bar glass-fill",
        isDown ? "chart-bar-down" : undefined,
        fillClass,
      )}
      style={{ height: `${share * FULL_PERCENT}%` }}
    />
  );
}

/* ── the line and the area ─────────────────────────────────────────────── */

/**
 * A period's point sits over the middle of its column, and the line stops at
 * the period we are in: what follows has not happened.
 */
function pointsOf(
  bars: readonly TrendBar[],
  series: Series,
): readonly PeriodPoint[] {
  return bars
    .map((bar, index) => ({
      id: bar.id,
      index,
      isAhead: bar.isAhead,
      x: ((index + 0.5) / bars.length) * FULL_PERCENT,
      y: FULL_PERCENT - series.shareOf(bar) * FULL_PERCENT,
    }))
    .filter((point) => !point.isAhead);
}

/** Both series as curves over the columns. */
function TrendLines({
  bars,
  shown,
  hover,
  isFilled,
}: MarkProps & { readonly isFilled: boolean }) {
  return shown.map((series) => (
    <PlotLine
      key={series.id}
      color={series.color}
      strokeClass={series.strokeClass}
      fillClass={series.fillClass}
      points={pointsOf(bars, series)}
      activeIndex={hover.isOpen ? hover.index : -1}
      isFilled={isFilled}
    />
  ));
}
