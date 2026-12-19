import {
  fetchDebtOverview,
  listDebts,
  type DebtOverviewRecord,
  type DebtRecord,
} from "@/lib/api/debts";
import { fetchWalletOptions } from "@/lib/api/wallets";
import { canReadMenu } from "@/lib/access/menus";
import { errorText } from "@/lib/auth/form-state";
import { requireAccessToken } from "@/lib/auth/session";
import { formatDayMonth, isoDayOf, todayInJakarta } from "@/lib/dates";
import type { DebtDirection, DebtStatus } from "@/lib/debt-fields";
import { formatBalance, formatFigure, formatMoney } from "@/lib/format";
import { plural } from "@/lib/i18n/plural";
import { getT } from "@/lib/i18n/server";
import type { Translate } from "@/lib/i18n/translate";
import type { MenuNode } from "@/types/access";
import type { CurrencyCode, MiniStat, Tone } from "@/types/ledger";

/**
 * The debts screen and the dashboard panel, served from `ledgerline-backend`.
 *
 * What is still owed, the percentage and the status are the backend's,
 * measured against `todayInJakarta()`; this side only phrases them.
 */

export type DebtDraft = {
  /** "" for a debt that does not exist yet. */
  readonly id: string;
  readonly direction: DebtDirection;
  readonly counterparty: string;
  readonly walletId: string;
  readonly currency: CurrencyCode;
  readonly amount: string;
  /** The ISO day it was borrowed or lent. */
  readonly occurredOn: string;
  /** The stamp it already has; "" for a new one. Kept while the day is unchanged. */
  readonly occurredAt: string;
  /** "" for no due date. */
  readonly dueDate: string;
  readonly note: string;
};

export type DebtCard = {
  readonly id: string;
  readonly direction: DebtDirection;
  readonly counterparty: string;
  readonly wallet: string;
  readonly currency: CurrencyCode;
  readonly outstanding: string;
  readonly outstandingAmount: number;
  readonly amount: string;
  readonly paid: string;
  readonly percent: number;
  /** "Since 3 Dec · due 31 Jan" */
  readonly meta: string;
  readonly status: string;
  readonly statusTone: Tone;
  readonly isSettled: boolean;
  readonly note: string;
  readonly draft: DebtDraft;
};

export type WalletChoice = {
  readonly value: string;
  readonly label: string;
  readonly currency: CurrencyCode;
};

export type DebtsScreen = {
  readonly payable: readonly DebtCard[];
  readonly receivable: readonly DebtCard[];
  readonly settled: readonly DebtCard[];
  readonly stats: readonly MiniStat[];
  readonly subtitle: string;
  readonly wallets: readonly WalletChoice[];
  /** Null when there is no wallet for the money to move through. */
  readonly draft: DebtDraft | null;
  readonly today: string;
  readonly error: string;
};

const STATUS_TONE: Readonly<Record<DebtStatus, Tone>> = {
  settled: "income",
  overdue: "expense",
  due_soon: "warn",
  open: "muted",
};

export function debtStatusLabel(t: Translate, record: DebtRecord): string {
  const days = record.daysLeft ?? 0;
  switch (record.status) {
    case "settled":
      return record.direction === "payable" ? t("Paid off") : t("Paid back");
    case "overdue":
      return t("{daysLeft} overdue", { daysLeft: plural(t, -days, "day") });
    case "due_soon":
      if (days === 0) {
        return t("Due today");
      }
      return days === 1 ? t("Due tomorrow") : t("Due in {days} days", { days });
    case "open":
      return record.dueDate ? t("Due {date}", { date: formatDayMonth(t, record.dueDate) }) : t("No due date");
  }
}

export function debtStatusTone(status: DebtStatus): Tone {
  return STATUS_TONE[status];
}

function metaOf(t: Translate, record: DebtRecord): string {
  const parts = [t("Since {date}", { date: formatDayMonth(t, isoDayOf(record.occurredAt)) })];
  if (record.dueDate && record.status !== "open") {
    parts.push(t("due {date}", { date: formatDayMonth(t, record.dueDate) }));
  }
  if (record.walletName) {
    parts.push(record.walletName);
  }
  return parts.join(" · ");
}

function toDraft(record: DebtRecord): DebtDraft {
  return {
    id: record.id,
    direction: record.direction,
    counterparty: record.counterparty,
    walletId: record.walletId,
    currency: record.currency,
    amount: formatFigure(record.amount, record.currency),
    occurredOn: isoDayOf(record.occurredAt),
    occurredAt: record.occurredAt,
    dueDate: record.dueDate,
    note: record.note,
  };
}

function toCard(t: Translate, record: DebtRecord): DebtCard {
  return {
    id: record.id,
    direction: record.direction,
    counterparty: record.counterparty,
    wallet: record.walletName,
    currency: record.currency,
    outstanding: formatMoney(record.outstanding, record.currency),
    outstandingAmount: record.outstanding,
    amount: formatMoney(record.amount, record.currency),
    paid: formatMoney(record.paid, record.currency),
    percent: record.percent,
    meta: metaOf(t, record),
    status: debtStatusLabel(t, record),
    statusTone: STATUS_TONE[record.status],
    isSettled: record.status === "settled",
    note: record.note,
    draft: toDraft(record),
  };
}

function sideNote(t: Translate, active: number, overdue: number, noun: string): string {
  const count = plural(t, active, noun);
  return overdue > 0 ? t("{count} · {overdue} overdue", { count, overdue }) : count;
}

function toStats(t: Translate, overview: DebtOverviewRecord): readonly MiniStat[] {
  const { currency, payable, receivable, net } = overview;
  return [
    {
      id: "payable",
      label: t("You owe"),
      value: formatMoney(payable.outstanding, currency),
      tone: payable.outstanding > 0 ? "expense" : "text",
      note: sideNote(t, payable.activeCount, payable.overdueCount, "debt"),
    },
    {
      id: "receivable",
      label: t("Owed to you"),
      value: formatMoney(receivable.outstanding, currency),
      tone: receivable.outstanding > 0 ? "income" : "text",
      note: sideNote(t, receivable.activeCount, receivable.overdueCount, "loan"),
    },
    {
      id: "net",
      label: t("Net position"),
      value: formatBalance(net, currency),
      tone: net < 0 ? "expense" : net > 0 ? "income" : "text",
      note:
        overview.uncountedDebts > 0
          ? t("{count} in another currency, not counted here", { count: plural(t, overview.uncountedDebts, "debt") })
          : t("Counted in your net worth"),
    },
  ];
}

function blankDraft(wallets: readonly WalletChoice[], today: string): DebtDraft | null {
  const [wallet] = wallets;
  if (!wallet) {
    return null;
  }
  return {
    id: "",
    direction: "payable",
    counterparty: "",
    walletId: wallet.value,
    currency: wallet.currency,
    amount: "",
    occurredOn: today,
    occurredAt: "",
    dueDate: "",
    note: "",
  };
}

/** The list and the totals above it fail together: the header states their sum. */
export async function getDebtsScreen(): Promise<DebtsScreen> {
  const t = await getT();
  const accessToken = await requireAccessToken();
  const today = todayInJakarta();

  const [listed, overview, walletOptions] = await Promise.all([
    listDebts(accessToken, today),
    fetchDebtOverview(accessToken, today),
    fetchWalletOptions(accessToken),
  ]);

  const wallets = walletOptions.ok
    ? walletOptions.data.map((option) => ({
        value: option.id,
        label: option.name,
        currency: option.currency,
      }))
    : [];
  const form = { wallets, draft: blankDraft(wallets, today), today };

  if (!listed.ok || !overview.ok) {
    return {
      ...form,
      payable: [],
      receivable: [],
      settled: [],
      stats: [],
      subtitle: t("Your debts could not be read"),
      error: listed.ok ? (overview.ok ? "" : errorText(t, overview.error)) : errorText(t, listed.error),
    };
  }

  const cards = listed.data.map((record) => toCard(t, record));
  const active = cards.filter((card) => !card.isSettled);
  const { payable, receivable } = overview.data;

  return {
    ...form,
    payable: active.filter((card) => card.direction === "payable"),
    receivable: active.filter((card) => card.direction === "receivable"),
    settled: cards.filter((card) => card.isSettled),
    stats: toStats(t, overview.data),
    subtitle:
      cards.length === 0
        ? t("Keep track of money you borrowed or lent")
        : t("{payable} to pay · {receivable} to collect", {
            payable: plural(t, payable.activeCount, "debt"),
            receivable: plural(t, receivable.activeCount, "loan"),
          }),
    error: "",
  };
}

/* ── the dashboard panel ───────────────────────────────────────────────── */

export type DebtWidgetRow = {
  readonly id: string;
  readonly direction: DebtDirection;
  readonly counterparty: string;
  readonly outstanding: string;
  readonly status: string;
  readonly statusTone: Tone;
};

export type DebtWidget = {
  /** False for a role that may not read the debts menu: the panel says so instead. */
  readonly allowed: boolean;
  readonly stats: readonly MiniStat[];
  readonly upcoming: readonly DebtWidgetRow[];
  readonly isEmpty: boolean;
  readonly error: string;
};

const NO_DEBT_WIDGET: DebtWidget = { allowed: false, stats: [], upcoming: [], isEmpty: true, error: "" };

export async function getDebtWidget(menus: readonly MenuNode[]): Promise<DebtWidget> {
  if (!canReadMenu(menus, "debts")) {
    return NO_DEBT_WIDGET;
  }
  const t = await getT();
  const accessToken = await requireAccessToken();
  const result = await fetchDebtOverview(accessToken, todayInJakarta());
  if (!result.ok) {
    return { ...NO_DEBT_WIDGET, allowed: true, error: errorText(t, result.error) };
  }

  const overview = result.data;
  return {
    allowed: true,
    stats: toStats(t, overview),
    upcoming: overview.upcoming.map((record) => ({
      id: record.id,
      direction: record.direction,
      counterparty: record.counterparty,
      outstanding: formatMoney(record.outstanding, record.currency),
      status: debtStatusLabel(t, record),
      statusTone: STATUS_TONE[record.status],
    })),
    isEmpty: overview.payable.activeCount + overview.receivable.activeCount === 0 && overview.uncountedDebts === 0,
    error: "",
  };
}
