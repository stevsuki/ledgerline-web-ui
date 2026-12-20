import { listCategories } from "@/lib/api/categories";
import {
  fetchTransactionOverview,
  fetchTransactionTrend,
  type CategorySpendRecord,
  type TransactionOverviewRecord,
  type TransactionPeriodRecord,
  type TrendPointRecord,
} from "@/lib/api/transactions";
import {
  fetchWalletOptions,
  fetchWalletOverview,
  listWallets,
  type WalletOverviewRecord,
  type WalletRecord,
} from "@/lib/api/wallets";
import { requireAccessToken } from "@/lib/auth/session";
import { RAMP_STEPS, colorOrBlank } from "@/lib/category-fields";
import { smoothAreaPath, smoothPath } from "@/lib/curve";
import {
  addDays,
  isoDayOf,
  monthLabel,
  parseIsoDate,
  todayInJakarta,
} from "@/lib/dates";
import { countedAssets, toShares } from "@/lib/data/wallets";
import { THIS_MONTH, type RecentTransactions } from "@/lib/data/transactions";
import {
  DEFAULT_CURRENCY,
  formatBalance,
  formatCompactMoney,
  formatMoney,
  formatPercent,
  formatPrecisePercent,
  formatSignedPercent,
  shareOf,
} from "@/lib/format";
import { roundTicks, topOf } from "@/lib/scale";
import { squarify, type TreemapTile } from "@/lib/treemap";
import type { ApiResult } from "@/types/api";
import type {
  CurrencyCode,
  ColorKey,
  SparkPoint,
  Sparkline,
  SummaryStat,
  Tone,
  TrendMode,
} from "@/types/ledger";
import type { Translate } from "@/lib/i18n/translate";
import { getT } from "@/lib/i18n/server";
import { plural } from "@/lib/i18n/plural";
import { errorText } from "@/lib/auth/form-state";

/**
 * Everything the dashboard prints, phrased from the API's own totals. The
 * insights screen has its own reader in `lib/data/insights.ts`.
 */

/* ── the trend chart ───────────────────────────────────────────────────── */

/** One period, scaled and phrased here; the API sends when it starts and the figures. */
export type TrendBar = {
  readonly id: string;
  readonly label: string;
  /** The days it covers, for the tooltip — "7–13 December". */
  readonly title: string;
  /** Both figures as shares of the axis, 0–1. */
  readonly incomeShare: number;
  readonly expenseShare: number;
  /** The net as a share of its own axis, below zero where more left than came in. */
  readonly netShare: number;
  readonly incomeLabel: string;
  readonly expenseLabel: string;
  readonly netLabel: string;
  readonly isLoss: boolean;
  /** A week that has not started: nothing in it is not the same as nothing spent. */
  readonly isAhead: boolean;
};

/** A gridline, as a share of the axis it sits on. */
export type TrendTick = {
  readonly id: string;
  readonly label: string;
  readonly share: number;
};

export type TrendData = {
  readonly bars: readonly TrendBar[];
  /** The axis income and expense share. */
  readonly ticks: readonly TrendTick[];
  /** The net's own: against the other, a month that broke even would not show. */
  readonly netTicks: readonly TrendTick[];
};

const FULL_PERCENT = 100;

/* ── donut geometry — ported from the artboard's `arc(i)` ──────────────── */

const CENTER = 90;
const OUTER_RADIUS = 88;
const INNER_RADIUS = 64;
const SLICE_GAP = 0.022;
const QUARTER_TURN = Math.PI / 2;
const FULL_TURN = Math.PI * 2;

function pointOn(radius: number, angle: number): readonly [number, number] {
  return [CENTER + radius * Math.cos(angle), CENTER + radius * Math.sin(angle)];
}

function arcPath(startAngle: number, endAngle: number): string {
  const [x1, y1] = pointOn(OUTER_RADIUS, startAngle);
  const [x2, y2] = pointOn(OUTER_RADIUS, endAngle);
  const [x3, y3] = pointOn(INNER_RADIUS, endAngle);
  const [x4, y4] = pointOn(INNER_RADIUS, startAngle);
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;

  return [
    `M${x1} ${y1}`,
    `A${OUTER_RADIUS} ${OUTER_RADIUS} 0 ${largeArc} 1 ${x2} ${y2}`,
    `L${x3} ${y3}`,
    `A${INNER_RADIUS} ${INNER_RADIUS} 0 ${largeArc} 0 ${x4} ${y4}`,
    "Z",
  ].join("");
}

export type DonutSegment = {
  readonly id: string;
  readonly label: string;
  readonly step: ColorKey;
  /** The entries behind the slice: this category, this month, money out. */
  readonly href: string;
  readonly path: string;
  readonly percent: string;
  readonly value: string;
  /** Its share of the spend, 0–1 — what the other three forms are drawn from. */
  readonly share: number;
  /** That share as a width, for one track divided between the categories. */
  readonly width: string;
  /** The same spend against the largest category's, for a ranked bar. */
  readonly barWidth: string;
  /** Where its tile sits in the treemap. */
  readonly tile: TreemapTile;
};

/** The treemap is laid out for a box this many times wider than it is tall. */
const TREEMAP_ASPECT = 2.5;
const WIDTH_PRECISION = 3;

function widthOf(share: number): string {
  return `${(share * FULL_PERCENT).toFixed(WIDTH_PRECISION)}%`;
}

export type DonutData = {
  readonly segments: readonly DonutSegment[];
  readonly totalLabel: string;
  readonly totalValue: string;
  readonly totalNote: string;
};

/* ── the dashboard's four stats ────────────────────────────────────────── */

/** A rising expense is bad news, a rising income is good — hence two of these. */
function toneForSpendChange(ratio: number): Tone {
  if (ratio === 0) {
    return "muted";
  }
  return ratio > 0 ? "expense" : "income";
}

const STAT_DELTA_DIGITS = 1;

/* ── the dashboard, from the API ───────────────────────────────────────── */

/**
 * Four stat cards, a donut, and a bar chart, all measured over the same month.
 *
 * The deltas are what make this screen a single read rather than four: each one
 * is a ratio of two figures, so both have to be counted the same way and on the
 * same data. `GET /transactions/overview` answers the reported month and the one
 * before it together for exactly that reason.
 *
 * Where a comparison cannot honestly be made the delta says so rather than
 * printing a number. An empty earlier month is not "0%" — it is no comparison at
 * all, and a "0%" beside a month that earned nothing would read as "unchanged".
 */

const NO_DELTA = "—";

/** A ratio against last month, or `null` when there is nothing to divide by. */
function changeAgainst(current: number, prior: number): number | null {
  return prior === 0 ? null : (current - prior) / prior;
}

type Delta = { readonly delta: string; readonly deltaTone: Tone; readonly deltaNote: string };

function deltaOf(ratio: number | null, tone: Tone, note: string, missingNote: string): Delta {
  if (ratio === null) {
    return { delta: NO_DELTA, deltaTone: "muted", deltaNote: missingNote };
  }
  return {
    delta: formatSignedPercent(ratio, STAT_DELTA_DIGITS),
    deltaTone: tone,
    deltaNote: note,
  };
}

/** Expense is stored negative; a spend reads as a magnitude. */
function spentOf(period: TransactionPeriodRecord): number {
  return -period.moneyOut;
}

/**
 * The category that grew the most against last month, or "" when none did.
 *
 * A month where everything fell has no "driven by" — naming whichever category
 * fell least would turn a quiet month into a culprit.
 */
function drivenBy(
  current: readonly CategorySpendRecord[],
  previous: readonly CategorySpendRecord[],
): string {
  const before = new Map(previous.map((entry) => [entry.categoryId, entry.spent]));

  let leader = "";
  let biggest = 0;
  for (const entry of current) {
    const rise = entry.spent - (before.get(entry.categoryId) ?? 0);
    if (rise > biggest) {
      biggest = rise;
      leader = entry.name;
    }
  }
  return leader;
}

const NOTHING_LAST_MONTH = "no figure last month";

function balanceStat(t: Translate, 
  held: number,
  overview: TransactionOverviewRecord,
  blockedNote: string,
): SummaryStat {
  // What the month opened with, read back from what it holds now. It only holds
  // while the headline counts every wallet — see `dashboardBalanceBlocked`. A
  // transfer to a wallet the headline leaves out moved it too, so it comes off.
  const opening = held - overview.current.net - overview.transferNet;
  const ratio = blockedNote === "" ? changeAgainst(held, opening) : null;

  return {
    id: "balance",
    label: t("Total balance"),
    value: formatBalance(held, overview.baseCurrency),
    icon: "wallet",
    iconTone: "muted",
    valueTone: "text",
    ...deltaOf(
      ratio,
      ratio !== null && ratio < 0 ? "expense" : "income",
      t("vs the start of the month"),
      blockedNote === "" ? t(NOTHING_LAST_MONTH) : blockedNote,
    ),
  };
}

function incomeStat(t: Translate, overview: TransactionOverviewRecord, monthName: string): SummaryStat {
  const { current, previous } = overview;
  const ratio = changeAgainst(current.moneyIn, previous.moneyIn);

  return {
    id: "income",
    label: t("Income, {monthName}", { monthName }),
    value: formatMoney(current.moneyIn, overview.baseCurrency),
    icon: "up",
    iconTone: "income",
    valueTone: "income",
    ...deltaOf(
      ratio,
      ratio !== null && ratio < 0 ? "expense" : "income",
      plural(t, current.incomeEntries, "entry", "entries"),
      t(NOTHING_LAST_MONTH),
    ),
  };
}

function expenseStat(t: Translate, overview: TransactionOverviewRecord, monthName: string): SummaryStat {
  const { current, previous } = overview;
  const ratio = changeAgainst(spentOf(current), spentOf(previous));
  const leader = drivenBy(current.byCategory, previous.byCategory);

  return {
    id: "expense",
    label: t("Expense, {monthName}", { monthName }),
    value: formatMoney(spentOf(current), overview.baseCurrency),
    icon: "down",
    iconTone: "expense",
    valueTone: "text",
    ...deltaOf(
      ratio,
      toneForSpendChange(ratio ?? 0),
      leader === ""
        ? plural(t, current.expenseEntries, "entry", "entries")
        : t("driven by {leader}", { leader: leader.toLowerCase() }),
      t(NOTHING_LAST_MONTH),
    ),
  };
}

/** Not a month-on-month change: the share of what came in that stayed in. */
function keptDelta(t: Translate, net: number, moneyIn: number): Delta {
  if (moneyIn <= 0) {
    return { delta: NO_DELTA, deltaTone: "muted", deltaNote: t("no income this month") };
  }
  // A month that spent more than it earned kept nothing; a negative share of
  // income is a figure nobody can act on, so the line says what happened.
  if (net < 0) {
    return { delta: NO_DELTA, deltaTone: "muted", deltaNote: t("spent more than came in") };
  }
  return {
    delta: formatPrecisePercent(shareOf(net, moneyIn)),
    deltaTone: "income",
    deltaNote: t("of income kept"),
  };
}

function savedStat(t: Translate, overview: TransactionOverviewRecord): SummaryStat {
  const { net, moneyIn } = overview.current;

  return {
    id: "saved",
    label: t("Net saved"),
    value: formatBalance(net, overview.baseCurrency),
    icon: "flag",
    iconTone: "accent",
    valueTone: net < 0 ? "expense" : "text",
    ...keptDelta(t, net, moneyIn),
  };
}

/**
 * Why the balance delta cannot be stated, or "" when it can.
 *
 * The opening balance is inferred by taking this month's net back off what the
 * wallets hold now, and that inference has two ways of being wrong. Restating a
 * wallet's balance mid-month folds part of the month into the stated figure, so
 * subtracting the net removes it twice. And the headline counts only wallets in
 * the black, so while one is overdrawn the figure the net is taken off is not the
 * figure the net moved. Both are hidden rather than approximated.
 */
function dashboardBalanceBlocked(t: Translate, 
  wallets: readonly WalletRecord[],
  base: CurrencyCode,
  overdrawn: number,
  monthStartIso: string,
): string {
  if (overdrawn !== 0) {
    return t("a wallet is overdrawn");
  }

  const restated = wallets.some(
    (wallet) =>
      wallet.includeInTotal &&
      wallet.currency === base &&
      isoDayOf(wallet.balanceUpdatedAt) >= monthStartIso,
  );
  return restated ? t("a balance was restated this month") : "";
}

/* ── the donut ─────────────────────────────────────────────────────────── */

/** A category's stored colour, or a ramp step by position when it was never given one. */
function stepOf(color: string, index: number): ColorKey {
  return colorOrBlank(color) || RAMP_STEPS[index % RAMP_STEPS.length];
}

function toDonut(t: Translate, 
  categories: readonly CategorySpendRecord[],
  monthName: string,
  base: CurrencyCode,
): { readonly donut: DonutData; readonly caption: string } {
  const total = categories.reduce((sum, entry) => sum + entry.spent, 0);

  // The ring starts at twelve o'clock and is walked clockwise, each slice taking
  // the share of a full turn its own share of the spend is.
  let angle = -QUARTER_TURN;

  const largest = Math.max(0, ...categories.map((entry) => entry.spent));
  const tiles = squarify(
    categories.map((entry) => entry.spent),
    TREEMAP_ASPECT,
  );

  const segments = categories.map((entry, index) => {
    const share = shareOf(entry.spent, total);
    const start = angle;
    const end = start + share * FULL_TURN;
    angle = end;

    return {
      id: entry.categoryId,
      label: entry.name,
      step: stepOf(entry.color, index),
      href: spendingHref(t, entry.categoryId),
      path: arcPath(start, end - SLICE_GAP),
      percent: formatPercent(share),
      value: formatMoney(entry.spent, base),
      share,
      width: widthOf(share),
      barWidth: widthOf(shareOf(entry.spent, largest)),
      tile: tiles[index] ?? NO_TILE,
    };
  });

  return {
    donut: {
      segments,
      totalLabel: t("Total spent"),
      totalValue: formatMoney(total, base),
      totalNote: plural(t, categories.length, "category", "categories"),
    },
    caption: `${monthName} · ${formatMoney(total, base)}`,
  };
}

/** The ledger, narrowed to what a slice was summed from. */
function spendingHref(t: Translate, categoryId: string): string {
  const query = new URLSearchParams({
    category: categoryId,
    type: "expense",
    range: t(THIS_MONTH),
  });
  return `/transactions?${query.toString()}`;
}

const NO_TILE: TreemapTile = { left: 0, top: 0, width: 0, height: 0 };

/* ── the bar chart ─────────────────────────────────────────────────────── */

const SHORT_MONTH_LENGTH = 3;

function shortMonth(t: Translate, start: string): string {
  const date = new Date(start);
  return monthLabel(t, date).split(" ")[0].slice(0, SHORT_MONTH_LENGTH);
}

/** "7–13 December", cut to the month the weeks are counted in. */
function weekTitle(t: Translate, startIso: string, monthStart: Date): string {
  const start = parseIsoDate(startIso);
  if (start === null) {
    return startIso;
  }
  const monthEnd = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0);
  const sunday = addDays(start, DAYS_TO_SUNDAY);
  const from = start < monthStart ? monthStart : start;
  const to = sunday > monthEnd ? monthEnd : sunday;
  const month = monthLabel(t, monthStart).split(" ")[0];
  return from.getDate() === to.getDate()
    ? `${from.getDate()} ${month}`
    : `${from.getDate()}–${to.getDate()} ${month}`;
}

const DAYS_TO_SUNDAY = 6;

function toTicks(
  marks: readonly number[],
  base: CurrencyCode,
): readonly TrendTick[] {
  const top = topOf(marks);
  return marks.map((value) => ({
    id: String(value),
    label: formatCompactMoney(value, base),
    share: shareOf(value, top),
  }));
}

function toTrend(t: Translate, 
  points: readonly TrendPointRecord[],
  mode: TrendMode,
  base: CurrencyCode,
  today: string,
): TrendData {
  // Both series read one axis, and the axis ends on a round number past the
  // tallest figure, so every gridline is a sum somebody can say out loud.
  const marks = roundTicks(
    Math.max(
      0,
      ...points.map((point) => Math.max(point.moneyIn, -point.moneyOut)),
    ),
  );

  // The net has a scale of its own: it is the difference of the two, so against
  // their peak a month that broke nearly even would be a bar too short to see.
  const netMarks = roundTicks(
    Math.max(
      0,
      ...points.map((point) => Math.abs(point.moneyIn + point.moneyOut)),
    ),
  );

  const monthStart =
    parseIsoDate(`${today.slice(0, MONTH_ISO_LENGTH)}-01`) ?? new Date();

  const bars = points.map((point, index) => {
    const spent = -point.moneyOut;
    const net = point.moneyIn - spent;
    const start = isoDayOf(point.start);
    const isWeekly = mode === "weekly";
    return {
      id: point.start,
      label: isWeekly ? `W${index + 1}` : shortMonth(t, point.start),
      title: isWeekly
        ? weekTitle(t, start, monthStart)
        : monthLabel(t, new Date(point.start)),
      incomeShare: shareOf(point.moneyIn, topOf(marks)),
      expenseShare: shareOf(spent, topOf(marks)),
      netShare: shareOf(net, topOf(netMarks)),
      incomeLabel: formatMoney(point.moneyIn, base),
      expenseLabel: formatMoney(spent, base),
      netLabel: formatBalance(net, base),
      isLoss: net < 0,
      isAhead: start > today && point.moneyIn === 0 && spent === 0,
    };
  });

  return {
    // A month with nothing on record is a sentence, not a row of empty columns.
    bars: topOf(marks) === 0 ? [] : bars,
    ticks: toTicks(marks, base),
    netTicks: toTicks(netMarks, base),
  };
}

const EMPTY_TREND: TrendData = { bars: [], ticks: [], netTicks: [] };

/* ── the line behind a stat ────────────────────────────────────────────── */

const SPARK_TOP = 12;
const SPARK_FLOOR = 88;
const MIN_SPARK_POINTS = 2;

/** One month of a sparkline: when it began, its figure, and how to print it. */
type SparkMonth = {
  readonly start: string;
  readonly value: number;
  readonly label: string;
};

/** Six monthly figures as a line in a 100×100 box, or nothing to draw yet. */
function toSpark(
  t: Translate,
  months: readonly SparkMonth[],
  tone: Tone,
): Sparkline | undefined {
  const values = months.map((month) => month.value);
  const recorded = values.filter((value) => value !== 0).length;
  if (recorded < MIN_SPARK_POINTS) {
    return undefined;
  }
  const lowest = Math.min(0, ...values);
  const range = Math.max(...values) - lowest;
  const points: readonly SparkPoint[] = months.map((month, index) => ({
    id: month.start,
    title: monthLabel(t, new Date(month.start)),
    value: month.label,
    x: (index / (months.length - 1)) * FULL_PERCENT,
    y: SPARK_FLOOR - shareOf(month.value - lowest, range) * (SPARK_FLOOR - SPARK_TOP),
  }));
  const end = points[points.length - 1];
  return {
    line: smoothPath(points),
    area: smoothAreaPath(points, FULL_PERCENT),
    endX: end.x,
    endY: end.y,
    tone,
    points,
  };
}

type Sparks = {
  readonly income?: Sparkline;
  readonly expense?: Sparkline;
  readonly saved?: Sparkline;
};

function sparksOf(
  t: Translate,
  points: readonly TrendPointRecord[],
  base: CurrencyCode,
): Sparks {
  const monthsOf = (
    valueOf: (point: TrendPointRecord) => number,
    format: (value: number, currency: CurrencyCode) => string,
  ): readonly SparkMonth[] =>
    points.map((point) => {
      const value = valueOf(point);
      return { start: point.start, value, label: format(value, base) };
    });
  return {
    income: toSpark(t, monthsOf((point) => point.moneyIn, formatMoney), "income"),
    expense: toSpark(t, monthsOf((point) => -point.moneyOut, formatMoney), "expense"),
    saved: toSpark(
      t,
      monthsOf((point) => point.moneyIn + point.moneyOut, formatBalance),
      "accent",
    ),
  };
}

function trendLabel(t: Translate, mode: TrendMode, count: number, monthName: string): string {
  return mode === "weekly"
    ? t("Weeks 1–{count}, {monthName}", { count, monthName })
    : t("{count} months to {monthName}", { count, monthName });
}

/* ── the screen ────────────────────────────────────────────────────────── */

export type DashboardScreen = {
  readonly subtitle: string;
  readonly stats: readonly SummaryStat[];
  readonly donut: DonutData;
  readonly donutCaption: string;
  /** What went wrong with the month's figures; the stats and the donut share it. */
  readonly monthError: string;
  readonly trend: TrendData;
  readonly trendLabel: string;
  readonly trendError: string;
  /** Rows in another currency, which none of the figures above absorb. */
  readonly uncountedNote: string;
};

function emptyDonut(t: Translate): DonutData {
  return {
    segments: [],
    totalLabel: t("Total spent"),
    totalValue: formatMoney(0, DEFAULT_CURRENCY),
    totalNote: plural(t, 0, "category", "categories"),
  };
}

/** Days left in the month a day falls in, counted from the real calendar. */
function daysLeftInMonth(todayIso: string): number {
  const today = parseIsoDate(todayIso);
  if (today === null) {
    return 0;
  }
  const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  return lastDay - today.getDate();
}

function uncountedNote(t: Translate, count: number): string {
  return count === 0
    ? ""
    : t("{count} in another currency, not counted here", { count: plural(t, count, "entry", "entries") });
}

/**
 * Every panel on the dashboard, read together.
 *
 * A failure does not take the page down, unlike `/budgets`: no panel here states
 * the sum of another, so a trend that could not be read is one panel saying so
 * beside three that are still true. The month's figures are one read, though, so
 * the stats and the donut fail as a pair.
 */
export async function getDashboardScreen(mode: TrendMode): Promise<DashboardScreen> {
  const t = await getT();
  const accessToken = await requireAccessToken();
  // The stat cards draw six months whatever range the chart is on; on the
  // monthly one that is the same answer, so it is asked for once.
  const monthlyRead = fetchTransactionTrend(accessToken, "monthly");
  const [overview, trend, monthly, walletOverview, wallets] = await Promise.all([
    fetchTransactionOverview(accessToken),
    mode === "monthly" ? monthlyRead : fetchTransactionTrend(accessToken, mode),
    monthlyRead,
    fetchWalletOverview(accessToken),
    listWallets(accessToken),
  ]);

  const today = todayInJakarta();
  const monthStartIso = `${today.slice(0, MONTH_ISO_LENGTH)}-01`;
  const monthName = monthLabel(t, new Date(monthStartIso));
  const subtitle = t("{monthName} · {today} left in the cycle", { monthName, today: plural(t, daysLeftInMonth(today), "day") });

  const monthReadable = overview.ok && walletOverview.ok;
  const month = monthReadable
    ? toDonut(t, 
        overview.data.current.byCategory,
        monthName,
        overview.data.baseCurrency,
      )
    : { donut: emptyDonut(t), caption: monthName };

  let stats: readonly SummaryStat[] = [];
  if (monthReadable) {
    const blocked = dashboardBalanceBlocked(t, 
      wallets.ok ? wallets.data : [],
      walletOverview.data.baseCurrency,
      walletOverview.data.overdrawn,
      monthStartIso,
    );
    const { baseCurrency, totalHeld } = walletOverview.data;
    const sparks = monthly.ok
      ? sparksOf(t, monthly.data.points, monthly.data.baseCurrency)
      : {};
    stats = [
      {
        ...balanceStat(t, totalHeld, overview.data, blocked),
        split: toShares(
          countedAssets(wallets.ok ? wallets.data : [], baseCurrency),
          totalHeld,
        ),
      },
      { ...incomeStat(t, overview.data, monthName), spark: sparks.income },
      { ...expenseStat(t, overview.data, monthName), spark: sparks.expense },
      { ...savedStat(t, overview.data), spark: sparks.saved },
    ];
  }

  return {
    subtitle,
    stats,
    donut: month.donut,
    donutCaption: month.caption,
    monthError: monthError(t, overview, walletOverview),
    trend: trend.ok
      ? toTrend(t, trend.data.points, mode, trend.data.baseCurrency, today)
      : EMPTY_TREND,
    trendLabel: trendLabel(t, mode, trend.ok ? trend.data.points.length : 0, monthName),
    trendError: trend.ok ? "" : errorText(t, trend.error),
    uncountedNote: overview.ok ? uncountedNote(t, overview.data.otherEntries) : "",
  };
}

const MONTH_ISO_LENGTH = 7;

/* ── the setup checklist ───────────────────────────────────────────────── */

/**
 * What a new account still has to do before this screen can say anything.
 *
 * Every panel below the card answers a question about money that has been
 * recorded, so on a fresh account all of them answer "none" at once. Five
 * panels each explaining their own emptiness is not an answer to "where do I
 * start" — this card is, and it retires itself the moment it stops being one.
 *
 * A step is ticked from the account's own data rather than from a flag, so the
 * card cannot disagree with the screen under it.
 */
export type SetupStep = {
  readonly id: string;
  readonly label: string;
  readonly hint: string;
  readonly done: boolean;
  /** Where the step is done, or "" when it opens the add-transaction sheet. */
  readonly href: string;
  readonly action: string;
};

export type SetupChecklist = {
  readonly steps: readonly SetupStep[];
  readonly doneCount: number;
  readonly show: boolean;
};

const HIDDEN_CHECKLIST: SetupChecklist = {
  steps: [],
  doneCount: 0,
  show: false,
};

function categoryHint(t: Translate, count: number): string {
  return count === 0
    ? t("Add the first one to file a transaction against it")
    : t("{count} were set up for you", { count: plural(t, count, "category", "categories") });
}

function walletHint(t: Translate, count: number): string {
  return count === 0
    ? t("Where the money sits — cash, a bank account, an e-wallet")
    : t("{count} on this account", { count: plural(t, count, "wallet") });
}

function entryHint(t: Translate, hasEntry: boolean): string {
  return hasEntry
    ? t("Your ledger is running")
    : t("The first income or expense fills every panel below");
}

/**
 * Registration seeds the categories, so the two real gaps are a wallet and a
 * first entry. The card names all three anyway: a step already ticked is what
 * makes the two that are not read as a short list rather than a warning.
 */
export async function getSetupChecklist(
  recentRead: Promise<RecentTransactions>,
): Promise<SetupChecklist> {
  const t = await getT();
  const accessToken = await requireAccessToken();
  const [categories, wallets, recent] = await Promise.all([
    listCategories(accessToken),
    fetchWalletOptions(accessToken),
    recentRead,
  ]);

  // A read that failed is not a step left undone. Rather than tell an account
  // with wallets that it has none, the card stays out of the way — the panels
  // below state the failure on their own.
  if (!categories.ok || !wallets.ok || recent.error !== "") {
    return HIDDEN_CHECKLIST;
  }

  const hasEntry = recent.items.length > 0;
  const steps: readonly SetupStep[] = [
    {
      id: "categories",
      label: t("Categories ready"),
      hint: categoryHint(t, categories.data.length),
      done: categories.data.length > 0,
      href: "/categories",
      action: t("Add category"),
    },
    {
      id: "wallet",
      label: t("Add a wallet"),
      hint: walletHint(t, wallets.data.length),
      done: wallets.data.length > 0,
      href: "/wallets",
      action: t("Add wallet"),
    },
    {
      id: "entry",
      label: t("Record a transaction"),
      hint: entryHint(t, hasEntry),
      done: hasEntry,
      href: "",
      action: t("Add transaction"),
    },
  ];

  const doneCount = steps.filter((step) => step.done).length;
  return { steps, doneCount, show: doneCount < steps.length };
}

function monthError(
  t: Translate,
  overview: ApiResult<TransactionOverviewRecord>,
  walletOverview: ApiResult<WalletOverviewRecord>,
): string {
  if (!overview.ok) {
    return errorText(t, overview.error);
  }
  return walletOverview.ok ? "" : errorText(t, walletOverview.error);
}
