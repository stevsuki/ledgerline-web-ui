import {
  fetchSharedBudget,
  listSharedBudgets,
  listSharedEntries,
  listSharedInvites,
  type SharedBudgetRecord,
  type SharedBudgetSummary,
  type SharedCategoryRecord,
  type SharedEntryRecord,
  type SharedInviteRecord,
  type SharedMemberRecord,
} from "@/lib/api/shared";
import { failureState } from "@/lib/auth/form-state";
import { requireAccessToken } from "@/lib/auth/session";
import { RAMP_STEPS } from "@/lib/category-fields";
import {
  formatDayMonth,
  monthLabel,
  parseIsoDate,
  shiftMonth,
  todayInJakarta,
  toIsoDate,
} from "@/lib/dates";
import {
  formatBalance,
  formatFigure,
  formatMoney,
  formatSignedMoney,
  toTrackWidth,
} from "@/lib/format";
import { monthKeyOf, sharedHref } from "@/lib/shared-fields";
import { BG_TONE, RAMP_BG } from "@/lib/tone";
import type { CurrencyCode, MiniStat, Tone } from "@/types/ledger";
import type { Translate } from "@/lib/i18n/translate";
import { getT } from "@/lib/i18n/server";
import { plural } from "@/lib/i18n/plural";

/**
 * The shared budget screen, served from `ledgerline-backend`.
 *
 * Every figure is the backend's, summed over the month on screen — the one
 * `todayInJakarta()` falls in, unless `?month=` opens an earlier one: what was spent and put in, the balance, each member's share and
 * each category's. This side phrases them and works out one thing only — how
 * wide each member's share of the ribbon is drawn, from the very figures the
 * legend under it prints.
 */

/** A category at or past this share of its limit reads amber; past the whole of it, red. */
const WARN_PERCENT = 80;
const FULL_PERCENT = 100;

export type BudgetTab = {
  readonly id: string;
  readonly name: string;
  readonly href: string;
  readonly isCurrent: boolean;
};

export type InviteCard = {
  readonly id: string;
  readonly title: string;
  readonly meta: string;
};

export type MemberSplit = {
  readonly id: string;
  readonly label: string;
  readonly width: string;
  readonly fillClass: string;
};

export type SharedCategoryRow = {
  readonly id: string;
  readonly label: string;
  readonly spent: string;
  readonly limit: string;
  readonly width: string;
  readonly tone: Tone;
  /** What the edit form opens with. */
  readonly draft: SharedCategoryDraft;
};

export type SharedCategoryDraft = {
  /** "" for a category that does not exist yet. */
  readonly id: string;
  readonly name: string;
  readonly monthlyLimit: string;
};

export type SharedMemberRow = {
  readonly id: string;
  readonly name: string;
  readonly line: string;
  readonly role: string;
  readonly isOwner: boolean;
  readonly isInvited: boolean;
  /** The owner may take anyone else off, or withdraw an invitation. */
  readonly canRemove: boolean;
};

export type SharedEntryRow = {
  readonly id: string;
  readonly title: string;
  readonly meta: string;
  readonly amount: string;
  readonly isContribution: boolean;
  readonly canDelete: boolean;
};

export type CategoryChoice = {
  readonly value: string;
  readonly label: string;
};

/** The months either side of the one on screen; "" where there is none to go to. */
export type MonthNav = {
  readonly label: string;
  readonly previousHref: string;
  readonly nextHref: string;
};

export type SharedBudgetView = {
  readonly id: string;
  readonly name: string;
  readonly currency: CurrencyCode;
  readonly isOwner: boolean;
  readonly roleLabel: string;
  readonly month: string;
  /** An earlier month is read and corrected, not set up: limits and new entries belong to this one. */
  readonly isPastMonth: boolean;
  readonly monthNav: MonthNav;
  readonly meta: string;
  /** The strip the screen opens with: spent, put in, the pot, the limit. */
  readonly stats: readonly MiniStat[];
  readonly splits: readonly MemberSplit[];
  readonly formerNote: string;
  readonly categories: readonly SharedCategoryRow[];
  readonly members: readonly SharedMemberRow[];
  readonly entries: readonly SharedEntryRow[];
  readonly entriesError: string;
  readonly categoryChoices: readonly CategoryChoice[];
};

export type SharedScreen = {
  readonly tabs: readonly BudgetTab[];
  readonly invites: readonly InviteCard[];
  readonly budget: SharedBudgetView | null;
  readonly today: string;
  readonly error: string;
};

const ROLE_LABEL = { owner: "Owner", member: "Member" } as const;

/** Which month is on screen, and the day the backend is asked to read it by. */
type MonthWindow = {
  /** Any day of the month; today itself for the current one. */
  readonly date: string;
  /** What links carry: "" for the current month. */
  readonly param: string;
  readonly isPast: boolean;
};

/** `YYYY-MM` for an earlier month; anything else, a future one included, is this month. */
function monthWindow(requested: string, today: string): MonthWindow {
  const firstDay = `${requested}-01`;
  const isPast = parseIsoDate(firstDay) !== null && requested < monthKeyOf(today);
  return isPast
    ? { date: firstDay, param: requested, isPast }
    : { date: today, param: "", isPast };
}

function monthNavOf(t: Translate, budgetId: string, window: MonthWindow, today: string): MonthNav {
  const shown = parseIsoDate(window.date);
  if (!shown) {
    return { label: "", previousHref: "", nextHref: "" };
  }

  const hrefOf = (months: number): string => {
    const key = monthKeyOf(toIsoDate(shiftMonth(shown, months)));
    return sharedHref(budgetId, key === monthKeyOf(today) ? "" : key);
  };
  return {
    label: monthLabel(t, shown),
    previousHref: hrefOf(-1),
    nextHref: window.isPast ? hrefOf(1) : "",
  };
}

function monthOf(t: Translate, iso: string): string {
  const date = parseIsoDate(iso);
  return date ? monthLabel(t, date) : "";
}

function toneFor(usedPercent: number): Tone {
  if (usedPercent > FULL_PERCENT) {
    return "expense";
  }
  if (usedPercent >= WARN_PERCENT) {
    return "warn";
  }
  return "text";
}

function trackWidth(usedPercent: number): string {
  return `${Math.min(FULL_PERCENT, Math.max(0, usedPercent))}%`;
}

function memberName(t: Translate, member: SharedMemberRecord): string {
  const name = member.name || member.email;
  return member.isYou ? t("{name} (you)", { name }) : name;
}

function categoryRow(category: SharedCategoryRecord, currency: CurrencyCode): SharedCategoryRow {
  return {
    id: category.id,
    label: category.name,
    spent: formatMoney(category.spent, currency),
    limit: formatMoney(category.monthlyLimit, currency),
    width: trackWidth(category.usedPercent),
    tone: toneFor(category.usedPercent),
    draft: {
      id: category.id,
      name: category.name,
      monthlyLimit: formatFigure(category.monthlyLimit, currency),
    },
  };
}

function memberRow(t: Translate, 
  member: SharedMemberRecord,
  currency: CurrencyCode,
  viewerIsOwner: boolean,
): SharedMemberRow {
  const isOwner = member.role === "owner";
  const isInvited = member.status === "invited";
  const line = isInvited
    ? t("{email} · invited {since}, not accepted yet", { email: member.email, since: formatDayMonth(t, member.since) })
    : t("Put in {contributed} · spent {spent}", { contributed: formatMoney(member.contributed, currency), spent: formatMoney(member.spent, currency) });

  return {
    id: member.id,
    name: isInvited ? member.email : memberName(t, member),
    line,
    role: isInvited ? t("Invited") : t(ROLE_LABEL[member.role]),
    isOwner,
    isInvited,
    canRemove: viewerIsOwner && !isOwner,
  };
}

/**
 * Each member's spending as a share of the ribbon. The ribbon is the limit, or
 * what was spent when that is more, so an overspent month still fits the rail.
 */
function splitsOf(t: Translate, record: SharedBudgetRecord): readonly MemberSplit[] {
  const scale = Math.max(record.limit, record.spent);
  if (scale <= 0) {
    return [];
  }

  const active = record.members.filter((member) => member.status === "active");
  const splits: MemberSplit[] = active.map((member, index) => ({
    id: member.id,
    label: `${memberName(t, member)} ${formatMoney(member.spent, record.currency)}`,
    width: toTrackWidth(member.spent / scale),
    fillClass: RAMP_BG[RAMP_STEPS[index % RAMP_STEPS.length]],
  }));

  if (record.formerSpent > 0) {
    splits.push({
      id: "former",
      label: t("Former members {formerSpent}", { formerSpent: formatMoney(record.formerSpent, record.currency) }),
      width: toTrackWidth(record.formerSpent / scale),
      fillClass: BG_TONE.muted,
    });
  }
  return splits;
}

function categorySumNote(t: Translate, count: number): string {
  if (count === 0) {
    return t("No categories yet");
  }
  return count === 1 ? t("One category") : t("The sum of {count} categories", { count });
}

/**
 * The four figures a shared budget is read by, as the stat strip every other
 * money screen opens with. Each is the backend's; this only names them.
 */
function statsOf(t: Translate, 
  record: SharedBudgetRecord,
  month: string,
  isPastMonth: boolean,
): readonly MiniStat[] {
  const isOverdrawn = record.balance < 0;
  const leftNote = isPastMonth ? t("Left unspent") : t("Left to spend");
  const hasLimit = record.limit > 0;

  return [
    {
      id: "spent",
      label: t("Spent, {month}", { month }),
      value: formatMoney(record.spent, record.currency),
      tone: "text",
      note: hasLimit ? t("{usedPercent}% of the shared limit", { usedPercent: record.usedPercent }) : t("No limit set yet"),
    },
    {
      id: "contributed",
      label: t("Put in"),
      value: formatMoney(record.contributed, record.currency),
      tone: "income",
      note: t("By {activeMembers}", { activeMembers: plural(t, record.activeMembers, "member") }),
    },
    {
      id: "balance",
      label: t("In the pot"),
      value: formatBalance(record.balance, record.currency),
      tone: isOverdrawn ? "expense" : "text",
      note: isOverdrawn ? t("More spent than put in") : leftNote,
    },
    {
      id: "limit",
      label: t("Shared limit"),
      value: hasLimit ? formatMoney(record.limit, record.currency) : "—",
      tone: hasLimit ? "text" : "muted",
      note: categorySumNote(t, record.categories.length),
    },
  ];
}

function metaOf(t: Translate, record: SharedBudgetRecord): string {
  const members = plural(t, record.activeMembers, "member");
  if (record.categories.length === 0) {
    return t("{members} · no categories yet", { members });
  }
  return t("{members} · shared limit {limit}", { members, limit: formatMoney(record.limit, record.currency) });
}

function formerNoteOf(t: Translate, record: SharedBudgetRecord): string {
  if (record.formerSpent <= 0 && record.formerContributed <= 0) {
    return "";
  }
  return t("Includes {formerSpent} spent and {formerContributed} put in by people no longer on this budget.", { formerSpent: formatMoney(record.formerSpent, record.currency), formerContributed: formatMoney(record.formerContributed, record.currency) });
}

function entryRow(t: Translate, entry: SharedEntryRecord, currency: CurrencyCode): SharedEntryRow {
  const isContribution = entry.kind === "contribution";
  const who = entry.memberName || t("A former member");
  const meta = [who, formatDayMonth(t, entry.occurredOn), entry.note].filter(Boolean).join(" · ");

  return {
    id: entry.id,
    title: isContribution ? t("Put into the pot") : entry.categoryName,
    meta,
    amount: formatSignedMoney(isContribution ? entry.amount : -entry.amount, currency),
    isContribution,
    canDelete: entry.canDelete,
  };
}

function viewOf(t: Translate, 
  record: SharedBudgetRecord,
  entries: readonly SharedEntryRecord[],
  entriesError: string,
  window: MonthWindow,
  today: string,
): SharedBudgetView {
  const isOwner = record.role === "owner";
  const month = monthOf(t, record.month);

  return {
    id: record.id,
    name: record.name,
    currency: record.currency,
    isOwner,
    roleLabel: t(ROLE_LABEL[record.role]),
    month,
    isPastMonth: window.isPast,
    monthNav: monthNavOf(t, record.id, window, today),
    meta: metaOf(t, record),
    stats: statsOf(t, record, month, window.isPast),
    splits: splitsOf(t, record),
    formerNote: formerNoteOf(t, record),
    categories: record.categories.map((category) => categoryRow(category, record.currency)),
    members: record.members.map((member) => memberRow(t, member, record.currency, isOwner)),
    entries: entries.map((entry) => entryRow(t, entry, record.currency)),
    entriesError,
    categoryChoices: record.categories.map((category) => ({
      value: category.id,
      label: category.name,
    })),
  };
}

function inviteCard(t: Translate, invite: SharedInviteRecord): InviteCard {
  const from = invite.ownerName ? t("From {ownerName}", { ownerName: invite.ownerName }) : t("An invitation");
  return {
    id: invite.id,
    title: invite.budgetName,
    meta: t("{from} · {currency} · sent {invitedAt}", { from, currency: invite.currency, invitedAt: formatDayMonth(t, invite.invitedAt) }),
  };
}

function pick(
  budgets: readonly SharedBudgetSummary[],
  requested: string,
): SharedBudgetSummary | undefined {
  return budgets.find((budget) => budget.id === requested) ?? budgets[0];
}

/**
 * `requested` is the `?budget=` id; an unknown one falls back to the first
 * budget. `requestedMonth` is `?month=`, and falls back to this month.
 */
export async function getSharedScreen(
  requested: string,
  requestedMonth: string,
): Promise<SharedScreen> {
  const t = await getT();
  const accessToken = await requireAccessToken();
  const today = todayInJakarta();
  const window = monthWindow(requestedMonth, today);

  const [budgetsResult, invitesResult] = await Promise.all([
    listSharedBudgets(accessToken),
    listSharedInvites(accessToken),
  ]);

  // Invitations are their own panel; one unreadable list does not hide the other.
  const invites = invitesResult.ok ? invitesResult.data.map((item) => inviteCard(t, item)) : [];
  if (!budgetsResult.ok) {
    return {
      tabs: [],
      invites,
      budget: null,
      today,
      error: failureState(t, budgetsResult.error).error,
    };
  }

  const current = pick(budgetsResult.data, requested);
  const tabs = budgetsResult.data.map((budget) => ({
    id: budget.id,
    name: budget.name,
    href: sharedHref(budget.id, window.param),
    isCurrent: budget.id === current?.id,
  }));
  if (!current) {
    return { tabs, invites, budget: null, today, error: "" };
  }

  const [budgetResult, entriesResult] = await Promise.all([
    fetchSharedBudget(accessToken, window.date, current.id),
    listSharedEntries(accessToken, window.date, current.id),
  ]);
  if (!budgetResult.ok) {
    return { tabs, invites, budget: null, today, error: failureState(t, budgetResult.error).error };
  }

  const entries = entriesResult.ok ? entriesResult.data : [];
  const entriesError = entriesResult.ok ? "" : failureState(t, entriesResult.error).error;
  return {
    tabs,
    invites,
    budget: viewOf(t, budgetResult.data, entries, entriesError, window, today),
    today,
    error: "",
  };
}
