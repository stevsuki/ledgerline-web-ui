import {
  fetchReminders,
  type BillReminderRecord,
  type BudgetAlertRecord,
  type DebtReminderRecord,
  type GoalReminderRecord,
  type RemindersRecord,
} from "@/lib/api/reminders";
import { canReadMenu } from "@/lib/access/menus";
import { requireAccessToken } from "@/lib/auth/session";
import { formatDayMonth, monthLabel, parseIsoDate, todayInJakarta } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import type { MenuNode } from "@/types/access";
import type { Bill, BudgetAlert, Reminder, Tone } from "@/types/ledger";
import type { Translate } from "@/lib/i18n/translate";
import { getT } from "@/lib/i18n/server";
import { plural } from "@/lib/i18n/plural";
import { errorText } from "@/lib/auth/form-state";

/**
 * The reminders screen and the header bell, both phrased from `GET /reminders`.
 *
 * Every figure is the backend's — a budget's `used_percent`, a bill's
 * `days_left`, a goal's status — so the bell cannot raise an alarm the budgets
 * screen does not also show. Nothing here is stored or sent anywhere: a reminder
 * is simply what the account's own records say today.
 */

/** "Due soon" on a bill: the window the recurring screen flags in amber. */
const IMMINENT_DAYS = 7;

/** How many items the bell shows before it sends you to the screen. */
const BELL_LIMIT = 5;

const SHORT_MONTH_LENGTH = 3;
const DAY_DIGITS = 2;

function dueState(t: Translate, daysLeft: number): string {
  if (daysLeft < 0) {
    return t("{daysLeft} overdue", { daysLeft: plural(t, -daysLeft, "day") });
  }
  if (daysLeft === 0) {
    return t("Today");
  }
  return daysLeft === 1 ? t("Tomorrow") : t("In {daysLeft} days", { daysLeft });
}

function toBill(t: Translate, record: BillReminderRecord): Bill {
  const date = parseIsoDate(record.dueDate);
  const meta = [
    record.categoryName,
    record.walletName,
    record.isAutomatic ? t("Automatic") : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return {
    id: record.recurringId,
    month: date ? monthLabel(t, date).slice(0, SHORT_MONTH_LENGTH) : "",
    day: date ? String(date.getDate()).padStart(DAY_DIGITS, "0") : "",
    name: record.name,
    meta,
    state: dueState(t, record.daysLeft),
    amount: formatMoney(record.amount, record.currency),
    isImminent: record.daysLeft <= IMMINENT_DAYS,
  };
}

/** The figure a budget alerts against: its limit plus whatever rolled over. */
function spendableOf(record: BudgetAlertRecord): number {
  return record.monthlyLimit + record.carriedOver;
}

function daysRemaining(t: Translate, days: number): string {
  return t("{days} remaining", { days: plural(t, days, "day") });
}

function toBudgetAlert(t: Translate, 
  record: BudgetAlertRecord,
  reminders: RemindersRecord,
): BudgetAlert {
  const currency = reminders.budgetCurrency;
  const limit = formatMoney(spendableOf(record), currency);

  if (record.isOver) {
    return {
      id: `budget-${record.budgetId}`,
      icon: "warn",
      tone: "expense",
      title: t("{categoryName} is {remaining} over its {limit} limit", { categoryName: record.categoryName, remaining: formatMoney(-record.remaining, currency), limit }),
      meta: t("{spent} spent · {budgetDaysLeft}", { spent: formatMoney(record.spent, currency), budgetDaysLeft: daysRemaining(t, reminders.budgetDaysLeft) }),
    };
  }
  return {
    id: `budget-${record.budgetId}`,
    icon: "warn",
    tone: "warn",
    title: t("{categoryName} is at {usedPercent}% of its limit", { categoryName: record.categoryName, usedPercent: record.usedPercent }),
    meta: t("{remaining} left · alerts at {alertThresholdPercent}% · {budgetDaysLeft}", { remaining: formatMoney(record.remaining, currency), alertThresholdPercent: record.alertThresholdPercent, budgetDaysLeft: daysRemaining(t, reminders.budgetDaysLeft) }),
  };
}

function goalTitle(t: Translate, record: GoalReminderRecord): string {
  switch (record.status) {
    case "achieved":
      return t("{name} reached its target", { name: record.name });
    case "overdue":
      return t("{name} passed its target date", { name: record.name });
    default:
      return t("{name} is {monthsBehind} behind", { name: record.name, monthsBehind: plural(t, record.monthsBehind, "month") });
  }
}

const GOAL_TONE: Readonly<Partial<Record<GoalReminderRecord["status"], Tone>>> = {
  achieved: "income",
  overdue: "expense",
};

function toGoalAlert(t: Translate, record: GoalReminderRecord): BudgetAlert {
  const progress = t("{saved} of {targetAmount}", { saved: formatMoney(record.saved, record.currency), targetAmount: formatMoney(record.targetAmount, record.currency) });
  const date = record.targetDate ? t(" · target {targetDate}", { targetDate: formatDayMonth(t, record.targetDate) }) : "";

  return {
    id: `goal-${record.goalId}`,
    icon: record.status === "achieved" ? "check" : "flag",
    tone: GOAL_TONE[record.status] ?? "warn",
    title: goalTitle(t, record),
    meta: `${progress}${date}`,
  };
}

function billTitle(t: Translate, record: BillReminderRecord): string {
  const when = dueState(t, record.daysLeft).toLowerCase();
  if (record.daysLeft < 0) {
    return t("{name} is {when}", { name: record.name, when });
  }
  return record.isAutomatic
    ? t("{name} records itself {when}", { name: record.name, when })
    : t("{name} due {when}", { name: record.name, when });
}

function toBillReminder(t: Translate, record: BillReminderRecord): Reminder {
  return {
    id: `bill-${record.recurringId}`,
    icon: "calendar",
    tone: record.daysLeft < 0 ? "expense" : "text",
    title: billTitle(t, record),
    meta: `${formatMoney(record.amount, record.currency)} · ${formatDayMonth(t, record.dueDate)}`,
  };
}

function debtTitle(t: Translate, record: DebtReminderRecord): string {
  const when = dueState(t, record.daysLeft).toLowerCase();
  const name = record.counterparty;
  if (record.daysLeft < 0) {
    return record.direction === "payable"
      ? t("Your debt to {name} is {when}", { name, when })
      : t("{name}'s loan from you is {when}", { name, when });
  }
  return record.direction === "payable"
    ? t("Repay {name} {when}", { name, when })
    : t("{name} is due to pay you back {when}", { name, when });
}

function toDebtAlert(t: Translate, record: DebtReminderRecord): BudgetAlert {
  return {
    id: `debt-${record.debtId}`,
    icon: "lucide:handshake",
    tone: record.daysLeft < 0 ? "expense" : record.daysLeft <= IMMINENT_DAYS ? "warn" : "text",
    title: debtTitle(t, record),
    meta: t("{outstanding} left · due {date}", {
      outstanding: formatMoney(record.outstanding, record.currency),
      date: formatDayMonth(t, record.dueDate),
    }),
  };
}

/* ── the screen ────────────────────────────────────────────────────────── */

export type RemindersScreen = {
  readonly bills: readonly Bill[];
  readonly budgetAlerts: readonly BudgetAlert[];
  readonly goalAlerts: readonly BudgetAlert[];
  readonly debtAlerts: readonly BudgetAlert[];
  readonly horizonDays: number;
  readonly subtitle: string;
  readonly error: string;
};

function subtitleOf(t: Translate, reminders: RemindersRecord): string {
  const overdue = reminders.bills.filter((bill) => bill.daysLeft < 0).length;
  const parts = [
    plural(t, reminders.bills.length, "bill"),
    plural(t, reminders.budgetAlerts.length, "budget alert"),
  ];
  if (overdue > 0) {
    parts.push(t("{overdue} overdue", { overdue }));
  }
  return parts.join(" · ");
}

export async function getRemindersScreen(): Promise<RemindersScreen> {
  const t = await getT();
  const accessToken = await requireAccessToken();
  const result = await fetchReminders(accessToken, todayInJakarta());

  if (!result.ok) {
    return {
      bills: [],
      budgetAlerts: [],
      goalAlerts: [],
      debtAlerts: [],
      horizonDays: 0,
      subtitle: t("Your reminders could not be read"),
      error: errorText(t, result.error),
    };
  }

  const reminders = result.data;
  return {
    bills: reminders.bills.map((item) => toBill(t, item)),
    budgetAlerts: reminders.budgetAlerts.map((record) => toBudgetAlert(t, record, reminders)),
    goalAlerts: reminders.goals.map((item) => toGoalAlert(t, item)),
    debtAlerts: reminders.debts.map((item) => toDebtAlert(t, item)),
    horizonDays: reminders.horizonDays,
    subtitle: subtitleOf(t, reminders),
    error: "",
  };
}

/* ── the bell ──────────────────────────────────────────────────────────── */

/**
 * The few items most worth a glance, most urgent first: overdue bills, budgets
 * and debts, budgets over their limit, bills and debts due within a week,
 * budgets at their threshold, then goals. A role that may not read the reminders menu gets an empty bell rather
 * than a request it would be refused.
 */
export async function getNotifications(
  menus: readonly MenuNode[],
): Promise<readonly Reminder[]> {
  const t = await getT();
  if (!canReadMenu(menus, "reminders")) {
    return [];
  }

  const accessToken = await requireAccessToken();
  const result = await fetchReminders(accessToken, todayInJakarta());
  if (!result.ok) {
    return [];
  }

  const reminders = result.data;
  const alert = (record: BudgetAlertRecord): Reminder => toBudgetAlert(t, record, reminders);
  const overdue = reminders.bills.filter((bill) => bill.daysLeft < 0);
  const soon = reminders.bills.filter(
    (bill) => bill.daysLeft >= 0 && bill.daysLeft <= IMMINENT_DAYS,
  );
  const over = reminders.budgetAlerts.filter((record) => record.isOver);
  const near = reminders.budgetAlerts.filter((record) => !record.isOver);

  const lateDebts = reminders.debts.filter((debt) => debt.daysLeft < 0);
  const soonDebts = reminders.debts.filter(
    (debt) => debt.daysLeft >= 0 && debt.daysLeft <= IMMINENT_DAYS,
  );

  return [
    ...overdue.map((item) => toBillReminder(t, item)),
    ...lateDebts.map((item) => toDebtAlert(t, item)),
    ...over.map(alert),
    ...soon.map((item) => toBillReminder(t, item)),
    ...soonDebts.map((item) => toDebtAlert(t, item)),
    ...near.map(alert),
    ...reminders.goals.map((item) => toGoalAlert(t, item)),
  ].slice(0, BELL_LIMIT);
}
