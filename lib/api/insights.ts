import { apiRequest, withParsed, withQuery } from "@/lib/api/client";
import { isRecord, readEnum, readNumber, readString } from "@/lib/api/parse";
import { colorOrBlank } from "@/lib/category-fields";
import { SAVINGS_MONTH_STATES } from "@/lib/goal-fields";
import type { SavingsMonthRecord } from "@/lib/api/goals";
import { CURRENCY_ORDER } from "@/lib/wallet-fields";
import type { ApiResult } from "@/types/api";
import type { ColorKey, CurrencyCode } from "@/types/ledger";

/**
 * `GET /insights` — figures only. Six months of spending by category, the
 * twelve-month savings streak and what the schedule takes soon, all in the base
 * currency. Every sentence the screen prints is written on this side from them.
 */

export type MonthCategoryRecord = {
  readonly categoryId: string;
  readonly name: string;
  readonly color: ColorKey | "";
  readonly spent: number;
};

export type InsightMonthRecord = {
  /** The first of the month, ISO. */
  readonly start: string;
  readonly moneyIn: number;
  /** Negative, as the ledger stores an expense. */
  readonly moneyOut: number;
  readonly byCategory: readonly MonthCategoryRecord[];
};

export type InsightsRecord = {
  readonly baseCurrency: CurrencyCode;
  /** Oldest first; the last is the month today falls in. */
  readonly months: readonly InsightMonthRecord[];
  readonly streak: {
    readonly percent: number;
    readonly length: number;
    readonly months: readonly SavingsMonthRecord[];
  };
  readonly upcoming: {
    readonly days: number;
    readonly total: number;
    readonly items: readonly { readonly name: string; readonly amount: number; readonly dueDate: string }[];
    readonly uncounted: number;
  };
};

function readCount(raw: Record<string, unknown>, key: string): number {
  return readNumber(raw, key) ?? 0;
}

function records(raw: unknown): readonly Record<string, unknown>[] {
  return Array.isArray(raw) ? raw.filter(isRecord) : [];
}

function parseMonth(raw: Record<string, unknown>): InsightMonthRecord {
  return {
    start: readString(raw, "start") ?? "",
    moneyIn: readCount(raw, "money_in"),
    moneyOut: readCount(raw, "money_out"),
    byCategory: records(raw.by_category).map((entry) => ({
      categoryId: readString(entry, "category_id") ?? "",
      name: readString(entry, "name") ?? "",
      color: colorOrBlank(readString(entry, "color") ?? ""),
      spent: readCount(entry, "spent"),
    })),
  };
}

function parseInsights(raw: unknown): InsightsRecord | null {
  if (!isRecord(raw)) {
    return null;
  }
  const streak = isRecord(raw.streak) ? raw.streak : {};
  const upcoming = isRecord(raw.upcoming) ? raw.upcoming : {};

  return {
    baseCurrency: readEnum(raw, "base_currency", CURRENCY_ORDER, "IDR"),
    months: records(raw.months).map(parseMonth).filter((month) => month.start !== ""),
    streak: {
      percent: readCount(streak, "percent"),
      length: readCount(streak, "length"),
      months: records(streak.months).map((month) => ({
        start: readString(month, "start") ?? "",
        moneyIn: readCount(month, "money_in"),
        moneyOut: readCount(month, "money_out"),
        state: readEnum(month, "state", SAVINGS_MONTH_STATES, "no_income"),
      })),
    },
    upcoming: {
      days: readCount(upcoming, "days"),
      total: readCount(upcoming, "total"),
      items: records(upcoming.items).map((item) => ({
        name: readString(item, "name") ?? "",
        amount: readCount(item, "amount"),
        dueDate: readString(item, "due_date") ?? "",
      })),
      uncounted: readCount(upcoming, "uncounted"),
    },
  };
}

/** GET /insights?date= */
export async function fetchInsights(
  accessToken: string,
  today: string,
): Promise<ApiResult<InsightsRecord>> {
  return withParsed(
    await apiRequest({
      path: withQuery("/insights", { date: today }),
      method: "GET",
      accessToken,
    }),
    parseInsights,
  );
}
