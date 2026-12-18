import type { ReactNode } from "react";

import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { RollingFigure } from "@/components/ui/rolling-figure";
import { ShareStrip } from "@/components/ui/share-strip";
import { BG_TONE, TEXT_TONE, cx } from "@/lib/tone";
import type {
  MiniStat,
  ShareItem,
  Sparkline,
  SummaryStat,
  Tone,
} from "@/types/ledger";
import { Phrase } from "@/lib/i18n/client";

/** The auto-fitting stat strip six screens open with. */
export function StatGrid({
  children,
  minWidth = 200,
}: {
  readonly children: ReactNode;
  readonly minWidth?: number;
}) {
  return (
    <div
      className="stagger grid gap-4"
      style={{
        gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${minWidth}px), 1fr))`,
      }}
    >
      {children}
    </div>
  );
}

/** The artboard uses three sizes of stat card. */
export type StatSize = "compact" | "regular" | "large";

const STAT_SIZE: Readonly<
  Record<StatSize, { pad: string; value: string; note: string }>
> = {
  // Transactions: 15/18, a 20px value, no note.
  compact: {
    pad: "px-[18px] py-[15px]",
    value: "text-[20px] mt-[5px]",
    note: "mt-1",
  },
  // Recurring: 19/22, a 24px value.
  regular: {
    pad: "px-[22px] py-[19px]",
    value: "text-[24px] mt-2",
    note: "mt-[3px]",
  },
  // Users and audit: 19/22, the full 24.5px display value.
  large: {
    pad: "px-[22px] py-[19px]",
    value: "text-stat tracking-[-0.03em] mt-2.5",
    note: "mt-1",
  },
};

/** How a tone tints the tile its icon sits in, and the chip its change prints on. */
const TONE_WASH: Readonly<Record<Tone, string>> = {
  text: "bg-text/10",
  muted: "bg-text/[0.07]",
  income: "bg-income/[0.13]",
  expense: "bg-expense/[0.13]",
  warn: "bg-warn/[0.13]",
  accent: "bg-accent/[0.15]",
};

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

/**
 * Six months running along the foot of a card. It carries no figure of its own:
 * the card states the month, the chart below states the rest.
 */
function SparkFoot({ spark }: { readonly spark: Sparkline }) {
  return (
    <div
      aria-hidden="true"
      className="relative -mx-[22px] mt-auto h-[52px] overflow-hidden rounded-b-[15px]"
    >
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
        className={cx("spark-end", BG_TONE[spark.tone])}
        style={{ left: `${spark.endX}%`, top: `${spark.endY}%` }}
      />
    </div>
  );
}

/** Which wallets the total is made of, as a caption to the total. */
function SplitFoot({ split }: { readonly split: readonly ShareItem[] }) {
  const largest = split.reduce((best, item) =>
    Number.parseFloat(item.width) > Number.parseFloat(best.width) ? item : best,
  );
  return (
    <div className="mt-auto pt-4 pb-[19px]">
      <ShareStrip items={split} showKey={false} />
      <p className="text-meta text-muted mt-2 truncate"><Phrase
          text="Mostly {label}, {percent}"
          values={{ label: largest.label, percent: largest.percent }}
        />
      </p>
    </div>
  );
}

/** A card with nothing under its figure keeps the padding a foot would bring. */
function StatFoot({ stat }: { readonly stat: SummaryStat }) {
  if (stat.split && stat.split.length > 0) {
    return <SplitFoot split={stat.split} />;
  }
  return stat.spark ? (
    <SparkFoot spark={stat.spark} />
  ) : (
    <div className="h-[19px]" />
  );
}

/** The dashboard's four headline cards: value, change, and what led up to it. */
export function SummaryStatCard({ stat }: { readonly stat: SummaryStat }) {
  return (
    <Panel className="panel-live flex flex-col px-[22px] pt-[17px]">
      <div className="flex items-center justify-between gap-2">
        <span className="panel-kicker min-w-0 truncate">{stat.label}</span>
        <span
          className={cx(
            "grid size-7 flex-none place-items-center rounded-[9px]",
            TONE_WASH[stat.iconTone],
            TEXT_TONE[stat.iconTone],
          )}
        >
          <Icon name={stat.icon} size={14} />
        </span>
      </div>
      <p
        className={cx(
          "text-stat mt-2 font-[family-name:var(--font-heading)] font-semibold tracking-[-0.03em] tabular-nums",
          TEXT_TONE[stat.valueTone],
        )}
      >
        <RollingFigure value={stat.value} />
      </p>
      <p className="text-meta text-muted mt-2 mb-1 flex min-h-[20px] items-center gap-1.5">
        <span
          className={cx(
            "rounded-full px-[7px] py-px font-[family-name:var(--font-heading)] font-semibold tabular-nums",
            TONE_WASH[stat.deltaTone],
            TEXT_TONE[stat.deltaTone],
          )}
        >
          {stat.delta}
        </span>
        <span className="min-w-0 truncate" title={stat.deltaNote}>
          {stat.deltaNote}
        </span>
      </p>
      <StatFoot stat={stat} />
    </Panel>
  );
}

export function StatCard({
  stat,
  size,
}: {
  readonly stat: MiniStat;
  readonly size: StatSize;
}) {
  const shape = STAT_SIZE[size];

  return (
    <Panel className={cx("panel-live", shape.pad)}>
      <span className="panel-kicker">{stat.label}</span>
      <p
        className={cx(
          "font-[family-name:var(--font-heading)] font-semibold tabular-nums",
          shape.value,
          TEXT_TONE[stat.tone],
        )}
      >
        <RollingFigure value={stat.value} />
      </p>
      {stat.note ? (
        <p className={cx("text-meta text-muted", shape.note)}>{stat.note}</p>
      ) : null}
    </Panel>
  );
}

export function StatRow({
  stats,
  size,
}: {
  readonly stats: readonly MiniStat[];
  readonly size: StatSize;
}) {
  return (
    <StatGrid>
      {stats.map((stat) => (
        <StatCard key={stat.id} stat={stat} size={size} />
      ))}
    </StatGrid>
  );
}
