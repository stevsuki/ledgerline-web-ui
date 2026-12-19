import { apiRequest, withParsed, withQuery } from "@/lib/api/client";
import { knownIconOrBlank } from "@/lib/api/icon-key";
import { isRecord, readBoolean, readEnum, readNumber, readString } from "@/lib/api/parse";
import { colorOrBlank } from "@/lib/category-fields";
import { DEBT_DIRECTIONS, type DebtDirection } from "@/lib/debt-fields";
import { GOAL_STATUSES, type GoalStatus } from "@/lib/goal-fields";
import type { IconKey } from "@/lib/icon-choice";
import { RECURRING_FREQUENCIES, type RecurringFrequency } from "@/lib/recurring-fields";
import { CURRENCY_ORDER } from "@/lib/wallet-fields";
import type { ApiResult } from "@/types/api";
import type { ColorKey, CurrencyCode } from "@/types/ledger";

/**
 * `GET /reminders` — what is worth telling the account about today, read from
 * the schedule, the budgets and the goals as they stand. Nothing is stored and
 * nothing is sent: the screen and the bell are the only places it surfaces.
 */

export type BillReminderRecord = {
  readonly recurringId: string;
  readonly name: string;
  readonly walletName: string;
  readonly categoryName: string;
  readonly icon: IconKey | "";
  readonly amount: number;
  readonly currency: CurrencyCode;
  readonly frequency: RecurringFrequency;
  readonly dueDate: string;
  /** Negative when overdue. */
  readonly daysLeft: number;
  /** Recorded by the schedule itself when it falls due. */
  readonly isAutomatic: boolean;
};

export type BudgetAlertRecord = {
  readonly budgetId: string;
  readonly categoryName: string;
  readonly icon: IconKey | "";
  readonly color: ColorKey | "";
  readonly monthlyLimit: number;
  readonly carriedOver: number;
  readonly spent: number;
  readonly remaining: number;
  readonly usedPercent: number;
  readonly alertThresholdPercent: number;
  readonly isOver: boolean;
};

export type GoalReminderRecord = {
  readonly goalId: string;
  readonly name: string;
  readonly icon: IconKey | "";
  readonly status: GoalStatus;
  readonly percent: number;
  readonly saved: number;
  readonly targetAmount: number;
  readonly currency: CurrencyCode;
  readonly monthsBehind: number;
  readonly targetDate: string;
};

export type DebtReminderRecord = {
  readonly debtId: string;
  readonly direction: DebtDirection;
  readonly counterparty: string;
  readonly outstanding: number;
  readonly currency: CurrencyCode;
  readonly dueDate: string;
  /** Negative when overdue. */
  readonly daysLeft: number;
};

export type RemindersRecord = {
  readonly horizonDays: number;
  readonly budgetDaysLeft: number;
  readonly budgetCurrency: CurrencyCode;
  readonly bills: readonly BillReminderRecord[];
  readonly budgetAlerts: readonly BudgetAlertRecord[];
  readonly goals: readonly GoalReminderRecord[];
  readonly debts: readonly DebtReminderRecord[];
};

function readCount(raw: Record<string, unknown>, key: string): number {
  return readNumber(raw, key) ?? 0;
}

function parseList<T>(raw: unknown, parse: (entry: Record<string, unknown>) => T | null): readonly T[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const items: T[] = [];
  for (const entry of raw) {
    const item = isRecord(entry) ? parse(entry) : null;
    if (item) {
      items.push(item);
    }
  }
  return items;
}

function parseBill(raw: Record<string, unknown>): BillReminderRecord | null {
  const recurringId = readString(raw, "recurring_id");
  const dueDate = readString(raw, "due_date");
  if (!recurringId || !dueDate) {
    return null;
  }
  return {
    recurringId,
    name: readString(raw, "name") ?? "",
    walletName: readString(raw, "wallet_name") ?? "",
    categoryName: readString(raw, "category_name") ?? "",
    icon: knownIconOrBlank(readString(raw, "icon") ?? ""),
    amount: readCount(raw, "amount"),
    currency: readEnum(raw, "currency", CURRENCY_ORDER, "IDR"),
    frequency: readEnum(raw, "frequency", RECURRING_FREQUENCIES, "monthly"),
    dueDate,
    daysLeft: readCount(raw, "days_left"),
    isAutomatic: readBoolean(raw, "auto_record"),
  };
}

function parseAlert(raw: Record<string, unknown>): BudgetAlertRecord | null {
  const budgetId = readString(raw, "budget_id");
  if (!budgetId) {
    return null;
  }
  return {
    budgetId,
    categoryName: readString(raw, "category_name") ?? "",
    icon: knownIconOrBlank(readString(raw, "icon") ?? ""),
    color: colorOrBlank(readString(raw, "color") ?? ""),
    monthlyLimit: readCount(raw, "monthly_limit"),
    carriedOver: readCount(raw, "carried_over"),
    spent: readCount(raw, "spent"),
    remaining: readCount(raw, "remaining"),
    usedPercent: readCount(raw, "used_percent"),
    alertThresholdPercent: readCount(raw, "alert_threshold_percent"),
    isOver: readBoolean(raw, "is_over"),
  };
}

function parseGoal(raw: Record<string, unknown>): GoalReminderRecord | null {
  const goalId = readString(raw, "goal_id");
  if (!goalId) {
    return null;
  }
  return {
    goalId,
    name: readString(raw, "name") ?? "",
    icon: knownIconOrBlank(readString(raw, "icon") ?? ""),
    status: readEnum(raw, "status", GOAL_STATUSES, "behind"),
    percent: readCount(raw, "percent"),
    saved: readCount(raw, "saved"),
    targetAmount: readCount(raw, "target_amount"),
    currency: readEnum(raw, "currency", CURRENCY_ORDER, "IDR"),
    monthsBehind: readCount(raw, "months_behind"),
    targetDate: readString(raw, "target_date") ?? "",
  };
}

function parseDebt(raw: Record<string, unknown>): DebtReminderRecord | null {
  const debtId = readString(raw, "debt_id");
  const dueDate = readString(raw, "due_date");
  if (!debtId || !dueDate) {
    return null;
  }
  return {
    debtId,
    direction: readEnum(raw, "direction", DEBT_DIRECTIONS, "payable"),
    counterparty: readString(raw, "counterparty") ?? "",
    outstanding: readCount(raw, "outstanding"),
    currency: readEnum(raw, "currency", CURRENCY_ORDER, "IDR"),
    dueDate,
    daysLeft: readCount(raw, "days_left"),
  };
}

function parseReminders(raw: unknown): RemindersRecord | null {
  if (!isRecord(raw)) {
    return null;
  }
  return {
    horizonDays: readCount(raw, "horizon_days"),
    budgetDaysLeft: readCount(raw, "budget_days_left"),
    budgetCurrency: readEnum(raw, "budget_currency", CURRENCY_ORDER, "IDR"),
    bills: parseList(raw.bills, parseBill),
    budgetAlerts: parseList(raw.budget_alerts, parseAlert),
    goals: parseList(raw.goals, parseGoal),
    debts: parseList(raw.debts, parseDebt),
  };
}

/** GET /reminders?date= — measured against the caller's own day. */
export async function fetchReminders(
  accessToken: string,
  today: string,
): Promise<ApiResult<RemindersRecord>> {
  return withParsed(
    await apiRequest({
      path: withQuery("/reminders", { date: today }),
      method: "GET",
      accessToken,
    }),
    parseReminders,
  );
}
