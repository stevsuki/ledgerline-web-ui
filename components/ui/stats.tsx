import type { CSSProperties, ReactNode } from "react";

import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { RollingFigure } from "@/components/ui/rolling-figure";
import { ShareStrip } from "@/components/ui/share-strip";
import { SparkFoot } from "@/components/ui/spark-foot";
import { TEXT_TONE, cx } from "@/lib/tone";
import type {
  MiniStat,
  ShareItem,
  SummaryStat,
  Tone,
} from "@/types/ledger";
import { Phrase } from "@/lib/i18n/client";

/** The auto-fitting stat strip six screens open with. */
export function StatGrid({
  children,
  minWidth = 200,
  leads = false,
}: {
  readonly children: ReactNode;
  /** The first card is the headline, and takes more of a wide row. */
  readonly leads?: boolean;
  readonly minWidth?: number;
}) {
  return (
    <div
      className={cx("stagger stat-grid", leads && "stat-grid-leads")}
      style={{ "--stat-min": `${minWidth}px` } as CSSProperties}
    >
      {children}
    </div>
  );
}

/** How long a figure is, which is what a phone sizes it by — see `.stat-figure`. */
function figureStyle(value: string): CSSProperties {
  return { "--figure-chars": value.length } as CSSProperties;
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

/** The light in a card's corner. A figure with no tone of its own takes the screen's. */
const TONE_TINT: Readonly<Record<Tone, string>> = {
  text: "[--tint:var(--hue,var(--color-accent))]",
  muted: "[--tint:var(--hue,var(--color-accent))]",
  income: "[--tint:var(--color-income)]",
  expense: "[--tint:var(--color-expense)]",
  warn: "[--tint:var(--color-warn)]",
  accent: "[--tint:var(--color-accent)]",
};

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
export function SummaryStatCard({
  stat,
  isLead = false,
}: {
  readonly stat: SummaryStat;
  readonly isLead?: boolean;
}) {
  return (
    <Panel
      className={cx(
        "stat-card panel-live flex flex-col px-[var(--stat-pad)] pt-[17px]",
        isLead ? "stat-lead" : cx("stat-wash", TONE_TINT[stat.iconTone]),
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="panel-kicker min-w-0 truncate">{stat.label}</span>
        <span
          className={cx(
            "stat-icon grid size-7 flex-none place-items-center rounded-[9px]",
            TONE_WASH[stat.iconTone],
            TEXT_TONE[stat.iconTone],
          )}
        >
          <Icon name={stat.icon} size={14} />
        </span>
      </div>
      <p
        className={cx(
          "stat-figure mt-2 font-[family-name:var(--font-heading)] font-semibold tracking-[-0.03em] tabular-nums",
          isLead ? "stat-lead-figure" : "text-stat",
          TEXT_TONE[stat.valueTone],
        )}
        style={figureStyle(stat.value)}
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
    <Panel className={cx("stat-card stat-card-plain panel-live stat-wash", TONE_TINT[stat.tone], shape.pad)}>
      <span className="panel-kicker">{stat.label}</span>
      <p
        className={cx(
          "stat-figure font-[family-name:var(--font-heading)] font-semibold tabular-nums",
          shape.value,
          TEXT_TONE[stat.tone],
        )}
        style={figureStyle(stat.value)}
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
