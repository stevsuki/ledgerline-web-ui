import { apiRequest, withParsed, withQuery, withoutData } from "@/lib/api/client";
import { knownIconOrBlank } from "@/lib/api/icon-key";
import { isRecord, readEnum, readNumber, readString } from "@/lib/api/parse";
import {
  GOAL_STATUSES,
  SAVINGS_MONTH_STATES,
  type GoalStatus,
  type SavingsMonthState,
} from "@/lib/goal-fields";
import type { IconKey } from "@/lib/icon-choice";
import { CURRENCY_ORDER } from "@/lib/wallet-fields";
import type { ApiResult } from "@/types/api";
import type { CurrencyCode } from "@/types/ledger";

/**
 * The `/goals` endpoints.
 *
 * A goal is a target and the wallet its money is kept in; what it has saved is
 * summed from its contributions by the backend and never stored. The pace, the
 * projection and the status are the backend's too — each is measured against
 * the `?date=` this client sends, so "behind" means behind on the reader's day.
 */

const GOALS = "/goals";
const OVERVIEW = `${GOALS}/overview`;

export type GoalRecord = {
  readonly id: string;
  readonly walletId: string;
  readonly walletName: string;
  readonly name: string;
  /** The goal's tile, or "" when it has none. */
  readonly icon: IconKey | "";
  readonly currency: CurrencyCode;
  readonly targetAmount: number;
  /** An ISO day, or "" when the goal has no date. */
  readonly targetDate: string;
  readonly saved: number;
  readonly remaining: number;
  /** A whole percentage, floored by the backend so a goal one short never reads 100. */
  readonly percent: number;
  /** Averaged over the complete months after the goal was made; 0 with none. */
  readonly monthlyPace: number;
  /** What each month to the target date has to hold; 0 without a date. */
  readonly requiredMonthly: number;
  /** The first of the month the pace reaches the target, or "" with no pace. */
  readonly projectedMonth: string;
  readonly monthsBehind: number;
  readonly status: GoalStatus;
};

export type SavingsMonthRecord = {
  /** The first of the month, ISO. */
  readonly start: string;
  readonly moneyIn: number;
  /** Negative, as the ledger stores an expense. */
  readonly moneyOut: number;
  readonly state: SavingsMonthState;
};

export type GoalOverviewRecord = {
  readonly currency: CurrencyCode;
  readonly totalSaved: number;
  readonly totalTarget: number;
  readonly activeCount: number;
  readonly achievedCount: number;
  /** Goals kept in another currency, which the totals leave out. */
  readonly uncountedGoals: number;
  readonly streak: {
    /** The share of income a month has to keep to count. */
    readonly percent: number;
    readonly length: number;
    readonly months: readonly SavingsMonthRecord[];
  };
};

export type GoalContributionRecord = {
  readonly id: string;
  /** Negative for money taken back out. */
  readonly amount: number;
  readonly contributedOn: string;
  readonly note: string;
};

function readCount(raw: Record<string, unknown>, key: string): number {
  return readNumber(raw, key) ?? 0;
}

function parseGoal(raw: unknown): GoalRecord | null {
  if (!isRecord(raw)) {
    return null;
  }
  const id = readString(raw, "id");
  if (!id) {
    return null;
  }

  return {
    id,
    walletId: readString(raw, "wallet_id") ?? "",
    walletName: readString(raw, "wallet_name") ?? "",
    name: readString(raw, "name") ?? "",
    icon: knownIconOrBlank(readString(raw, "icon") ?? ""),
    currency: readEnum(raw, "currency", CURRENCY_ORDER, "IDR"),
    targetAmount: readCount(raw, "target_amount"),
    targetDate: readString(raw, "target_date") ?? "",
    saved: readCount(raw, "saved"),
    remaining: readCount(raw, "remaining"),
    percent: readCount(raw, "percent"),
    monthlyPace: readCount(raw, "monthly_pace"),
    requiredMonthly: readCount(raw, "required_monthly"),
    projectedMonth: readString(raw, "projected_month") ?? "",
    monthsBehind: readCount(raw, "months_behind"),
    status: readEnum(raw, "status", GOAL_STATUSES, "no_pace"),
  };
}

function parseList<T>(raw: unknown, parse: (entry: unknown) => T | null): readonly T[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const items: T[] = [];
  for (const entry of raw) {
    const item = parse(entry);
    if (item) {
      items.push(item);
    }
  }
  return items;
}

function parseSavingsMonth(raw: unknown): SavingsMonthRecord | null {
  if (!isRecord(raw)) {
    return null;
  }
  const start = readString(raw, "start");
  if (!start) {
    return null;
  }
  return {
    start,
    moneyIn: readCount(raw, "money_in"),
    moneyOut: readCount(raw, "money_out"),
    state: readEnum(raw, "state", SAVINGS_MONTH_STATES, "no_income"),
  };
}

function parseOverview(raw: unknown): GoalOverviewRecord | null {
  if (!isRecord(raw)) {
    return null;
  }
  const streak = isRecord(raw.streak) ? raw.streak : {};

  return {
    currency: readEnum(raw, "currency", CURRENCY_ORDER, "IDR"),
    totalSaved: readCount(raw, "total_saved"),
    totalTarget: readCount(raw, "total_target"),
    activeCount: readCount(raw, "active_count"),
    achievedCount: readCount(raw, "achieved_count"),
    uncountedGoals: readCount(raw, "uncounted_goals"),
    streak: {
      percent: readCount(streak, "percent"),
      length: readCount(streak, "length"),
      months: parseList(streak.months, parseSavingsMonth),
    },
  };
}

function parseContribution(raw: unknown): GoalContributionRecord | null {
  if (!isRecord(raw)) {
    return null;
  }
  const id = readString(raw, "id");
  if (!id) {
    return null;
  }
  return {
    id,
    amount: readCount(raw, "amount"),
    contributedOn: readString(raw, "contributed_on") ?? "",
    note: readString(raw, "note") ?? "",
  };
}

/** GET /goals?date= — every goal, oldest first; it does not page. */
export async function listGoals(
  accessToken: string,
  today: string,
): Promise<ApiResult<readonly GoalRecord[]>> {
  const result = await apiRequest({
    path: withQuery(GOALS, { date: today }),
    method: "GET",
    accessToken,
  });
  return result.ok ? { ...result, data: parseList(result.data, parseGoal) } : result;
}

/** GET /goals/overview?date= */
export async function fetchGoalOverview(
  accessToken: string,
  today: string,
): Promise<ApiResult<GoalOverviewRecord>> {
  return withParsed(
    await apiRequest({
      path: withQuery(OVERVIEW, { date: today }),
      method: "GET",
      accessToken,
    }),
    parseOverview,
  );
}

/** GET /goals/{id}/contributions — newest first. */
export async function listGoalContributions(
  accessToken: string,
  id: string,
): Promise<ApiResult<readonly GoalContributionRecord[]>> {
  const result = await apiRequest({
    path: `${GOALS}/${id}/contributions`,
    method: "GET",
    accessToken,
  });
  return result.ok
    ? { ...result, data: parseList(result.data, parseContribution) }
    : result;
}

export type GoalInput = {
  readonly walletId: string;
  readonly name: string;
  readonly icon: IconKey | "";
  readonly targetAmount: number;
  /** "" for a goal with no date. */
  readonly targetDate: string;
};

/** POST /goals — what is already put aside goes in as the first contribution. */
export async function createGoal(
  accessToken: string,
  today: string,
  input: GoalInput & { readonly openingAmount: number },
): Promise<ApiResult<GoalRecord>> {
  return withParsed(
    await apiRequest({
      path: withQuery(GOALS, { date: today }),
      method: "POST",
      accessToken,
      body: {
        wallet_id: input.walletId,
        name: input.name,
        icon: input.icon,
        target_amount: input.targetAmount,
        target_date: input.targetDate === "" ? null : input.targetDate,
        opening_amount: input.openingAmount,
      },
    }),
    parseGoal,
  );
}

/** PATCH /goals/{id} — an absent date is "unchanged", so a blank one says so explicitly. */
export async function updateGoal(
  accessToken: string,
  today: string,
  id: string,
  input: GoalInput,
): Promise<ApiResult<GoalRecord>> {
  const date =
    input.targetDate === ""
      ? { clear_target_date: true }
      : { target_date: input.targetDate };

  return withParsed(
    await apiRequest({
      path: withQuery(`${GOALS}/${id}`, { date: today }),
      method: "PATCH",
      accessToken,
      body: {
        wallet_id: input.walletId,
        name: input.name,
        icon: input.icon,
        target_amount: input.targetAmount,
        ...date,
      },
    }),
    parseGoal,
  );
}

/** DELETE /goals/{id} */
export async function deleteGoal(
  accessToken: string,
  id: string,
): Promise<ApiResult<null>> {
  return withoutData(
    await apiRequest({ path: `${GOALS}/${id}`, method: "DELETE", accessToken }),
  );
}

export type ContributionInput = {
  /** Signed: negative takes money back out. */
  readonly amount: number;
  readonly contributedOn: string;
  readonly note: string;
};

/** POST /goals/{id}/contributions */
export async function addGoalContribution(
  accessToken: string,
  today: string,
  id: string,
  input: ContributionInput,
): Promise<ApiResult<GoalRecord>> {
  return withParsed(
    await apiRequest({
      path: withQuery(`${GOALS}/${id}/contributions`, { date: today }),
      method: "POST",
      accessToken,
      body: {
        amount: input.amount,
        contributed_on: input.contributedOn,
        note: input.note,
      },
    }),
    parseGoal,
  );
}

/** DELETE /goals/{id}/contributions/{contributionId} */
export async function deleteGoalContribution(
  accessToken: string,
  today: string,
  id: string,
  contributionId: string,
): Promise<ApiResult<GoalRecord>> {
  return withParsed(
    await apiRequest({
      path: withQuery(`${GOALS}/${id}/contributions/${contributionId}`, { date: today }),
      method: "DELETE",
      accessToken,
    }),
    parseGoal,
  );
}
