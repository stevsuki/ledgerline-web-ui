import {
  fetchInsights,
  type InsightMonthRecord,
  type InsightsRecord,
} from "@/lib/api/insights";
import { requireAccessToken } from "@/lib/auth/session";
import { RAMP_STEPS } from "@/lib/category-fields";
import { formatDayMonth, monthLabel, parseIsoDate, todayInJakarta } from "@/lib/dates";
import {
  formatCompactMoney,
  formatMoney,
  formatPercent,
  formatSignedPercent,
  plainFigure,
  shareOf,
} from "@/lib/format";
import { roundTicks, topOf } from "@/lib/scale";
import type { CategoryRank, ColorKey, CurrencyCode, Insight, Tone } from "@/types/ledger";
import type { Translate } from "@/lib/i18n/translate";
import { getT } from "@/lib/i18n/server";
import { plural } from "@/lib/i18n/plural";
import { errorText } from "@/lib/auth/form-state";

/**
 * The insights screen, phrased from `GET /insights`.
 *
 * The backend sums; this side compares. Month-on-month sentences and the
 * ranking read the **last complete month** against the one before it — a month
 * still in progress always looks cheaper than a finished one, and an insight
 * that says "Transport is down 80%" on the 3rd is not an insight. The chart
 * shows all six months, the current one included and labelled as such.
 */

const FULL_PERCENT = 100;
const HEIGHT_PRECISION = 1;
const COMPARE_TOP_COUNT = 4;
const RANKING_COUNT = 6;
const RANK_DIGITS = 2;
const SHORT_MONTH_LENGTH = 3;
const MAX_NAMED_BILLS = 3;

/** The last complete month sits one before the current, which closes the list. */
const LAST_COMPLETE_OFFSET = 2;
const PRIOR_OFFSET = 3;

const ORDINALS = [
  "",
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
] as const;

function ordinal(count: number): string {
  return ORDINALS[count] ?? `${count}th`;
}

function monthName(t: Translate, iso: string): string {
  const date = parseIsoDate(iso);
  return date ? monthLabel(t, date).split(" ")[0] : iso;
}

/* ── one series per category ───────────────────────────────────────────── */

type CategorySeries = {
  readonly id: string;
  readonly name: string;
  readonly color: ColorKey;
  /** Spent per month, aligned with the months the API sent. */
  readonly values: readonly number[];
  readonly total: number;
};

function seriesOf(months: readonly InsightMonthRecord[]): readonly CategorySeries[] {
  const byId = new Map<string, { name: string; color: ColorKey | ""; values: number[] }>();

  months.forEach((month, index) => {
    for (const entry of month.byCategory) {
      const series = byId.get(entry.categoryId) ?? {
        name: entry.name,
        color: entry.color,
        values: months.map(() => 0),
      };
      series.values[index] = entry.spent;
      byId.set(entry.categoryId, series);
    }
  });

  return [...byId.entries()]
    .map(([id, series]) => ({
      id,
      name: series.name,
      color: series.color,
      values: series.values,
      total: series.values.reduce((sum, value) => sum + value, 0),
    }))
    .sort((a, b) => b.total - a.total)
    .map((series, index) => ({
      ...series,
      // A category never given a colour takes a ramp step by its rank here.
      color: series.color || RAMP_STEPS[index % RAMP_STEPS.length],
    }));
}

/* ── the cards ─────────────────────────────────────────────────────────── */

type Window = {
  readonly last: number;
  readonly prior: number;
  readonly lastName: string;
  readonly priorName: string;
};

function windowOf(t: Translate, months: readonly InsightMonthRecord[]): Window | null {
  const last = months.length - LAST_COMPLETE_OFFSET;
  const prior = months.length - PRIOR_OFFSET;
  if (prior < 0) {
    return null;
  }
  return {
    last,
    prior,
    lastName: monthName(t, months[last].start),
    priorName: monthName(t, months[prior].start),
  };
}

/** How many months in a row a category has grown, ending at `last`. */
function risingRun(values: readonly number[], last: number): number {
  let run = 0;
  for (let index = last; index > 0 && values[index] > values[index - 1]; index--) {
    run++;
  }
  return run;
}

function changeOf(current: number, prior: number): number | null {
  return prior === 0 ? null : (current - prior) / prior;
}

function risingInsight(t: Translate, 
  series: readonly CategorySeries[],
  window: Window,
  currency: CurrencyCode,
): Insight | null {
  const ranked = [...series].sort(
    (a, b) =>
      b.values[window.last] - b.values[window.prior] -
      (a.values[window.last] - a.values[window.prior]),
  );
  const top = ranked[0];
  if (!top) {
    return null;
  }
  const rise = top.values[window.last] - top.values[window.prior];
  if (rise <= 0) {
    return null;
  }

  const change = changeOf(top.values[window.last], top.values[window.prior]);
  const run = risingRun(top.values, window.last);
  const title =
    run > 1
      ? t("{name} climbed for the {run} month running", { name: top.name, run: ordinal(run), count: run })
      : t("{name} rose the most in {lastName}", { name: top.name, lastName: window.lastName });

  return {
    id: "ins-rising",
    kicker: change === null ? t("New spending") : t("Up {change}", { change: formatPercent(change) }),
    icon: "up",
    tone: "expense",
    title,
    body: t("{last} in {lastName}, {rise} more than {priorName}.", { last: formatMoney(top.values[window.last], currency), lastName: window.lastName, rise: formatMoney(rise, currency), priorName: window.priorName }),
  };
}

/** The most recent earlier month that was cheaper still, or "" when none was. */
function lastCheaperMonth(t: Translate, 
  values: readonly number[],
  months: readonly InsightMonthRecord[],
  last: number,
): string {
  for (let index = last - 1; index >= 0; index--) {
    if (values[index] <= values[last]) {
      return monthName(t, months[index].start);
    }
  }
  return "";
}

function fallingInsight(t: Translate, 
  series: readonly CategorySeries[],
  months: readonly InsightMonthRecord[],
  window: Window,
  currency: CurrencyCode,
): Insight | null {
  const ranked = [...series].sort(
    (a, b) =>
      a.values[window.last] - a.values[window.prior] -
      (b.values[window.last] - b.values[window.prior]),
  );
  const top = ranked[0];
  if (!top) {
    return null;
  }
  const drop = top.values[window.prior] - top.values[window.last];
  if (drop <= 0) {
    return null;
  }

  const change = changeOf(top.values[window.last], top.values[window.prior]) ?? 0;
  const since = lastCheaperMonth(t, top.values, months, window.last);
  const title = since
    ? t("{name} was its lowest since {since}", { name: top.name, since })
    : t("{name} was its lowest in {last}", { name: top.name, last: plural(t, window.last + 1, "month") });

  return {
    id: "ins-falling",
    kicker: t("Down {change}", { change: formatPercent(Math.abs(change)) }),
    icon: "down",
    tone: "income",
    title,
    body: t("{last} in {lastName} — {drop} below {priorName}.", { last: formatMoney(top.values[window.last], currency), lastName: window.lastName, drop: formatMoney(drop, currency), priorName: window.priorName }),
  };
}

function savingsInsight(t: Translate, record: InsightsRecord, window: Window): Insight | null {
  const month = record.months[window.last];
  if (month.moneyIn <= 0) {
    return null;
  }

  const kept = month.moneyIn + month.moneyOut;
  const { length, percent } = record.streak;
  const body =
    length > 0
      ? t("{length} in a row keeping {percent}% of income or more.", { length: plural(t, length, "month"), percent })
      : t("A month counts toward the streak once {percent}% of what came in stays.", { percent });

  if (kept < 0) {
    return {
      id: "ins-savings",
      kicker: t("Savings rate"),
      icon: "flag",
      tone: "expense",
      title: t("{lastName} spent {kept} more than came in", { lastName: window.lastName, kept: formatMoney(-kept, record.baseCurrency) }),
      body,
    };
  }
  return {
    id: "ins-savings",
    kicker: t("Savings rate"),
    icon: "flag",
    tone: "text",
    title: t("{kept} of income kept in {lastName}", { kept: formatPercent(kept / month.moneyIn), lastName: window.lastName }),
    body,
  };
}

function cashFlowInsight(t: Translate, record: InsightsRecord): Insight | null {
  const { items, total, days } = record.upcoming;
  if (items.length === 0) {
    return null;
  }

  const named = items.slice(0, MAX_NAMED_BILLS).map((item) => `${item.name} (${formatDayMonth(t, item.dueDate)})`);
  const rest = items.length - named.length;
  const list = rest > 0 ? t("{named} and {rest} more", { named: named.join(", "), rest }) : named.join(", ");

  return {
    id: "ins-cashflow",
    kicker: t("Cash flow"),
    icon: "calendar",
    tone: "warn",
    title: t("{total} leaves in the next {days} days", { total: formatMoney(total, record.baseCurrency), days }),
    body: `${plural(t, items.length, "scheduled item")}: ${list}.`,
  };
}

/* ── the chart and the ranking ─────────────────────────────────────────── */

export type ComparePart = {
  readonly id: string;
  readonly categoryId: string;
  readonly label: string;
  readonly color: ColorKey;
  readonly height: string;
  readonly value: string;
  /** Nothing spent that month, so there is no block to draw. */
  readonly isNone: boolean;
};

export type CompareColumn = {
  readonly id: string;
  readonly label: string;
  /** "October 2026", or "December 2026 so far" — what the tooltip is headed. */
  readonly title: string;
  readonly total: string;
  readonly parts: readonly ComparePart[];
};

/** A gridline: what it stands for, and how far up the plot it runs. */
export type CompareTick = {
  readonly id: string;
  readonly label: string;
  readonly bottom: string;
};

export type CompareLegendEntry = {
  readonly id: string;
  readonly label: string;
  readonly color: ColorKey;
};

function comparisonOf(t: Translate, 
  series: readonly CategorySeries[],
  months: readonly InsightMonthRecord[],
  currency: CurrencyCode,
): {
  readonly columns: readonly CompareColumn[];
  readonly ticks: readonly CompareTick[];
} {
  const charted = series.slice(0, COMPARE_TOP_COUNT);

  // Scaled to the round number past the tallest stack, so no month draws over the top.
  const stackOf = (index: number): number =>
    charted.reduce((sum, entry) => sum + entry.values[index], 0);
  const marks = roundTicks(
    Math.max(0, ...months.map((_, index) => stackOf(index))),
  );
  const top = topOf(marks);
  const heightOf = (value: number): string =>
    `${(shareOf(value, top) * FULL_PERCENT).toFixed(HEIGHT_PRECISION)}%`;

  const columns = months.map((month, index) => {
    const isCurrent = index === months.length - 1;
    const short = monthName(t, month.start).slice(0, SHORT_MONTH_LENGTH);
    const date = parseIsoDate(month.start);
    const full = date ? monthLabel(t, date) : month.start;
    return {
      id: month.start,
      label: isCurrent ? `${short}*` : short,
      title: isCurrent ? t("{full} so far", { full }) : full,
      total: formatMoney(stackOf(index), currency),
      parts: charted.map((entry) => ({
        id: `${month.start}-${entry.id}`,
        categoryId: entry.id,
        label: entry.name,
        color: entry.color,
        height: heightOf(entry.values[index]),
        value: formatMoney(entry.values[index], currency),
        isNone: entry.values[index] === 0,
      })),
    };
  });

  return {
    columns,
    ticks: marks.map((value) => ({
      id: String(value),
      label: formatCompactMoney(value, currency),
      bottom: heightOf(value),
    })),
  };
}

/** A rising expense is bad news, a falling one good. */
function toneForChange(ratio: number): Tone {
  if (ratio === 0) {
    return "muted";
  }
  return ratio > 0 ? "expense" : "income";
}

function rankingOf(t: Translate, 
  series: readonly CategorySeries[],
  window: Window,
  currency: CurrencyCode,
): readonly CategoryRank[] {
  const ranked = [...series]
    .filter((entry) => entry.values[window.last] > 0)
    .sort((a, b) => b.values[window.last] - a.values[window.last])
    .slice(0, RANKING_COUNT);
  const largest = ranked[0]?.values[window.last] ?? 0;

  return ranked.map((entry, index) => {
      const change = changeOf(entry.values[window.last], entry.values[window.prior]);
      return {
        rank: String(index + 1).padStart(RANK_DIGITS, "0"),
        label: entry.name,
        value: formatMoney(entry.values[window.last], currency),
        delta: change === null ? t("New") : formatSignedPercent(change),
        deltaTone: change === null ? "muted" : toneForChange(change),
        width: `${(shareOf(entry.values[window.last], largest) * FULL_PERCENT).toFixed(HEIGHT_PRECISION)}%`,
        color: entry.color,
      };
    });
}

/* ── the screen ────────────────────────────────────────────────────────── */

export type InsightsScreen = {
  readonly insights: readonly Insight[];
  readonly comparison: readonly CompareColumn[];
  readonly comparisonTicks: readonly CompareTick[];
  readonly legend: readonly CompareLegendEntry[];
  readonly comparisonNote: string;
  readonly ranking: readonly CategoryRank[];
  readonly rankingNote: string;
  readonly subtitle: string;
  readonly hasSpending: boolean;
  readonly error: string;
};

const EMPTY_SCREEN: Omit<InsightsScreen, "subtitle" | "error"> = {
  insights: [],
  comparison: [],
  comparisonTicks: [],
  legend: [],
  comparisonNote: "",
  ranking: [],
  rankingNote: "",
  hasSpending: false,
};

export async function getInsightsScreen(): Promise<InsightsScreen> {
  const t = await getT();
  const accessToken = await requireAccessToken();
  const result = await fetchInsights(accessToken, todayInJakarta());
  if (!result.ok) {
    return { ...EMPTY_SCREEN, subtitle: t("Insights could not be read"), error: errorText(t, result.error) };
  }

  const record = result.data;
  const window = windowOf(t, record.months);
  const series = seriesOf(record.months);
  if (!window || series.length === 0) {
    return {
      ...EMPTY_SCREEN,
      subtitle: t("Insights appear once spending is recorded"),
      error: "",
    };
  }

  const currency = record.baseCurrency;
  const insights = [
    risingInsight(t, series, window, currency),
    fallingInsight(t, series, record.months, window, currency),
    savingsInsight(t, record, window),
    cashFlowInsight(t, record),
  ].filter((insight): insight is Insight => insight !== null);

  const lastMonth = record.months[record.months.length - 1];
  const comparison = comparisonOf(t, series, record.months, currency);
  return {
    insights,
    comparison: comparison.columns,
    comparisonTicks: comparison.ticks,
    legend: series.slice(0, COMPARE_TOP_COUNT).map((entry) => ({
      id: entry.id,
      label: entry.name,
      color: entry.color,
    })),
    comparisonNote: t("Six months to {start}, top four categories · * month so far", { start: monthName(t, lastMonth.start) }),
    ranking: rankingOf(t, series, window, currency),
    rankingNote: t("{lastName}, change against {priorName}", { lastName: window.lastName, priorName: window.priorName }),
    subtitle: t("{lastName} against {priorName}, in {currency}", { lastName: window.lastName, priorName: window.priorName, currency }),
    hasSpending: true,
    error: "",
  };
}

/** One row per month and category, for the CSV the screen offers. */
export async function getInsightsExport(): Promise<{
  readonly ok: boolean;
  readonly rows: readonly (readonly string[])[];
}> {
  const accessToken = await requireAccessToken();
  const result = await fetchInsights(accessToken, todayInJakarta());
  if (!result.ok) {
    return { ok: false, rows: [] };
  }

  const currency = result.data.baseCurrency;
  const rows: string[][] = [["month", "category", "spent", "currency"]];
  for (const month of result.data.months) {
    for (const entry of month.byCategory) {
      rows.push([month.start.slice(0, "YYYY-MM".length), entry.name, plainFigure(entry.spent, currency), currency]);
    }
  }
  return { ok: true, rows };
}
