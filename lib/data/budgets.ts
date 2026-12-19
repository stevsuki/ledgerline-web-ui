import type { IconKey } from "@/lib/icon-choice";
import {
  fetchBudgetOverview,
  listBudgets,
  type BudgetAttentionRecord,
  type BudgetOverviewRecord,
  type BudgetRecord,
} from "@/lib/api/budgets";
import {
  fetchCategoryOptions,
  type CategoryOption,
} from "@/lib/api/categories";
import { requireAccessToken } from "@/lib/auth/session";
import { isPreset } from "@/lib/budget-fields";
import { ICON_BY_CATEGORY_KIND, RAMP_STEPS } from "@/lib/category-fields";
import { DEFAULT_CURRENCY, formatFigure, formatMoney } from "@/lib/format";
import type {
  ColorKey,
  CurrencyCode,
  ShareItem,
  Tone,
} from "@/types/ledger";
import { getT } from "@/lib/i18n/server";
import type { Translate } from "@/lib/i18n/translate";
import { plural } from "@/lib/i18n/plural";
import { errorText } from "@/lib/auth/form-state";

/**
 * The budgets screen, served from `ledgerline-backend`.
 *
 * Two calls answer it — `GET /budgets` for the cards and `GET /budgets/overview`
 * for the panel above them — and `getBudgetsScreen()` awaits them together for
 * the reason `getWalletsScreen()` does: the header states the sum of the very
 * cards printed under it, and read a moment apart the two could disagree in
 * front of someone who can add six figures themselves.
 *
 * Every percentage is the backend's whole number, used as it arrives. That is
 * what keeps a card's colour and its line in the attention list from ever
 * disagreeing: `budgetAttention` in the service and `toneFor` here compare the
 * same two integers, rather than each rounding a ratio of their own.
 */

/* ── how a budget prints ───────────────────────────────────────────────── */

/** A budget wears its category's tile; a category with none wears the kind's. */
function iconOf(record: { readonly icon: IconKey | "" }): IconKey {
  return record.icon === "" ? ICON_BY_CATEGORY_KIND.expense : record.icon;
}

/**
 * The ramp step a budget is drawn with.
 *
 * The colour is stored on the category, so adding a budget above another one
 * does not repaint the bar under it. Only a category that has never been given
 * one falls back to its position, and that step is the weak one: past seven,
 * two budgets share a colour and two slices cannot be told apart.
 */
function stepOf(color: ColorKey | "", index: number): ColorKey {
  return color === "" ? RAMP_STEPS[index % RAMP_STEPS.length] : color;
}

/**
 * Amber is the budget's own alert threshold rather than one flat number for
 * every row — a budget that says "alerts at 75%" and stays grey at 82% is
 * telling you two different things at once.
 *
 * The comparisons are the service's, integer for integer.
 */
function toneFor(record: BudgetRecord): Tone {
  if (record.isOver) {
    return "expense";
  }
  // A fixed commitment has no approach to warn about — it lands on its whole
  // limit in one payment, so amber here would fire every month and mean
  // nothing. Once it has landed it is settled rather than merely unremarkable,
  // and greys out: the eye should pass over what is done and stop on what is not.
  if (record.isFixed) {
    return record.usedPercent >= FULL_PERCENT ? "muted" : "text";
  }
  return record.usedPercent >= record.alertThresholdPercent ? "warn" : "text";
}

const FULL_PERCENT = 100;

/** A whole percentage as it prints. Never re-rounded — it arrived rounded. */
function percentLabel(percent: number): string {
  return `${percent}%`;
}

/** Clamped so an over-limit budget never overflows its track. */
function trackWidth(percent: number): string {
  return `${Math.min(FULL_PERCENT, percent)}%`;
}

/** A fixed payment is paid or it is not; a percentage of one says nothing. */
function statusOf(t: Translate, record: BudgetRecord): string {
  if (record.isOver) {
    return t("Over limit");
  }
  if (record.isFixed && record.usedPercent >= FULL_PERCENT) {
    return t("Paid");
  }
  return percentLabel(record.usedPercent);
}

/**
 * What this cycle may spend — the limit, plus whatever a rollover budget did
 * not spend last cycle. It is what the backend measured `used_percent` and
 * `remaining` against, so it is the figure the card states the spend against:
 * "Rp30.000 of Rp2.000.000" beside "Rp3.470.000 left" is two answers.
 */
function spendableOf(record: BudgetRecord): number {
  return record.monthlyLimit + record.carriedOver;
}

/**
 * A carry is named rather than folded in quietly: a limit someone set to
 * Rp2.000.000 printing as Rp3.500.000 needs the line to say where the rest came
 * from. A rollover budget with nothing carried in still says it rolls over —
 * that is the setting, and it holds for the cycles after this one.
 */
function rolloverNote(t: Translate, record: BudgetRecord): string {
  if (record.carriedOver > 0) {
    return t("{carriedOver} rolled over", { carriedOver: formatMoney(record.carriedOver, record.currency) });
  }
  return record.rollover ? t("rolls over") : "";
}

function metaOf(t: Translate, record: BudgetRecord): string {
  const alerts = record.isFixed
    ? t("Fixed commitment · alerts only if it changes")
    : t("Alerts at {alertThresholdPercent} of limit", { alertThresholdPercent: percentLabel(record.alertThresholdPercent) });
  const carry = rolloverNote(t, record);
  return carry === "" ? alerts : `${alerts} · ${carry}`;
}

/** "Rp180.000 over" / "Rp1.280.000 left", from the figure the backend signed. */
function remainingNote(t: Translate, remaining: number, currency: CurrencyCode): string {
  return remaining < 0
    ? t("{remaining} over", { remaining: formatMoney(remaining, currency) })
    : t("{remaining} left", { remaining: formatMoney(remaining, currency) });
}

/* ── the row ───────────────────────────────────────────────────────────── */

/** What the editor opens with. Every figure is a string, as a field holds one. */
export type BudgetDraft = {
  /** The budget's id, or "" for one that does not exist yet. */
  readonly id: string;
  readonly categoryId: string;
  readonly label: string;
  readonly limit: string;
  /** What the limit is written in: its own on a budget, the account's on a new one. */
  readonly currency: CurrencyCode;
  /** A whole percentage, e.g. "80". */
  readonly threshold: string;
  /** Whether the threshold needs the Custom field to be reachable at all. */
  readonly isCustomThreshold: boolean;
  /**
   * What carried in from last cycle, as a figure rather than a string: it is
   * not a field anybody edits, it is what the threshold is really measured
   * against while this cycle lasts. 0 on a budget that carried nothing.
   */
  readonly carriedOver: number;
  readonly rollover: boolean;
  readonly isFixed: boolean;
};

export type BudgetRow = {
  readonly id: string;
  readonly label: string;
  readonly icon: IconKey;
  /** The category's own colour, or null when it was never given one. */
  readonly color: ColorKey | null;
  /** "Alerts at 80% of limit · rolls over" */
  readonly meta: string;
  readonly tone: Tone;
  readonly isOver: boolean;
  readonly width: string;
  /** Where the alert threshold sits on the track; "" when there is none. */
  readonly thresholdWidth: string;
  readonly spent: string;
  /** What may be spent this cycle: the limit, with any carry already in it. */
  readonly limit: string;
  readonly remaining: string;
  readonly status: string;
  readonly draft: BudgetDraft;
};

function toDraft(record: BudgetRecord): BudgetDraft {
  return {
    id: record.id,
    categoryId: record.categoryId,
    label: record.categoryName,
    limit: formatFigure(record.monthlyLimit, record.currency),
    currency: record.currency,
    threshold: String(record.alertThresholdPercent),
    isCustomThreshold: !isPreset(record.alertThresholdPercent / FULL_PERCENT),
    carriedOver: record.carriedOver,
    rollover: record.rollover,
    isFixed: record.isFixed,
  };
}

function toRow(t: Translate, record: BudgetRecord): BudgetRow {
  return {
    id: record.id,
    label: record.categoryName,
    icon: iconOf(record),
    color: record.color === "" ? null : record.color,
    meta: metaOf(t, record),
    tone: toneFor(record),
    isOver: record.isOver,
    width: trackWidth(record.usedPercent),
    thresholdWidth: record.isFixed
      ? ""
      : trackWidth(record.alertThresholdPercent),
    spent: formatMoney(record.spent, record.currency),
    limit: formatMoney(spendableOf(record), record.currency),
    remaining: remainingNote(t, record.remaining, record.currency),
    status: statusOf(t, record),
    draft: toDraft(record),
  };
}

/* ── the allocation panel ──────────────────────────────────────────────── */

export type Allocation = {
  readonly total: string;
  readonly categoryCount: string;
  /**
   * "plus Rp800.000 rolled over", or "" when nothing carried in. The total
   * above is the plan alone, while the share and what is left below it answer
   * against the plan plus this, exactly as the backend summed them.
   */
  readonly carriedNote: string;
  /** The figure the panel is really consulted for. */
  readonly spent: string;
  readonly percentLabel: string;
  readonly remainingNote: string;
  readonly cycleNote: string;
  /** Whether that spend is early or late for the day of the month. */
  readonly paceNote: string;
  readonly paceTone: Tone;
  readonly isOver: boolean;
  /** "2 budgets in another currency", or "" when every one is counted. */
  readonly uncountedNote: string;
};

const PACE_OVER = "Over the allocation";
const PACE_AHEAD = "Ahead of the cycle's pace";
const PACE_WITHIN = "Within the cycle's pace";

type Pace = { readonly note: string; readonly tone: Tone };

/**
 * A share of the allocation only means something next to how much of the cycle
 * has gone: 90% spent is alarming on the 12th and unremarkable on the 30th.
 *
 * Nothing here is ever `income` green — that colour means money coming in, and
 * spending on plan is not income.
 */
function paceOf(t: Translate, usedPercent: number, elapsedPercent: number): Pace {
  if (usedPercent > FULL_PERCENT) {
    return { note: t(PACE_OVER), tone: "expense" };
  }
  if (usedPercent > elapsedPercent) {
    return { note: t(PACE_AHEAD), tone: "warn" };
  }
  return { note: t(PACE_WITHIN), tone: "muted" };
}

/**
 * Budgets the totals cannot honestly absorb, stated rather than dropped.
 *
 * The overview counts one currency, so a budget kept in another is left out of
 * every figure above — the same reason the wallets bar puts what it cannot add
 * up underneath it instead of folding it in at a guessed rate.
 */
function uncountedNote(t: Translate, overview: BudgetOverviewRecord): string {
  if (overview.uncountedBudgets === 0) {
    return "";
  }
  return t("{uncountedBudgets} in another currency, not counted here", { uncountedBudgets: plural(t, overview.uncountedBudgets, "budget") });
}

/**
 * What the share is a share *of*. Once something has rolled in, "of allocation"
 * names the wrong denominator: the backend divided by the allocation plus the
 * carry, and the total printed above this is the allocation on its own.
 */
function allocationBasis(t: Translate, carriedOver: number): string {
  return carriedOver > 0 ? t("allocation + rollover") : t("allocation");
}

function toAllocation(t: Translate, overview: BudgetOverviewRecord): Allocation {
  const pace = paceOf(t, overview.usedPercent, overview.cycleElapsedPercent);

  return {
    total: formatMoney(overview.totalAllocated, overview.currency),
    categoryCount: t("across {categoryCount}", { categoryCount: plural(t, overview.categoryCount, "category", "categories") }),
    carriedNote:
      overview.totalCarriedOver > 0
        ? t("plus {totalCarriedOver} rolled over", { totalCarriedOver: formatMoney(overview.totalCarriedOver, overview.currency) })
        : "",
    spent: formatMoney(overview.totalSpent, overview.currency),
    percentLabel: t("{usedPercent} of {basis}", { usedPercent: percentLabel(overview.usedPercent), basis: allocationBasis(t, overview.totalCarriedOver) }),
    remainingNote:
      overview.totalLeft < 0
        ? t("{totalLeft} over", { totalLeft: formatMoney(overview.totalLeft, overview.currency) })
        : t("{totalLeft} unspent", { totalLeft: formatMoney(overview.totalLeft, overview.currency) }),
    cycleNote: t("{daysLeft} left in cycle", { daysLeft: plural(t, overview.daysLeft, "day") }),
    paceNote: pace.note,
    paceTone: pace.tone,
    isOver: overview.isOver,
    uncountedNote: uncountedNote(t, overview),
  };
}

/**
 * The bar under "August allocated" — shares of the *limits*, not of the spend.
 *
 * Apportioned by the backend, leftovers already given to the last share, so the
 * ribbon always closes. The artboard drew the spending donut's shares here,
 * under a heading naming the allocation, so the two disagreed by whatever had
 * not been spent yet.
 */
function toShares(
  overview: BudgetOverviewRecord,
): readonly ShareItem[] {
  return overview.shares.map((share, index) => ({
    id: share.categoryId,
    label: share.categoryName,
    // The API states the share and not the limit behind it; the card below does.
    value: "",
    percent: `${share.percent}%`,
    width: `${share.percent}%`,
    color: stepOf(share.color, index),
  }));
}

/* ── needs attention ───────────────────────────────────────────────────── */

export type AttentionRun = {
  readonly text: string;
  readonly strong?: boolean;
};

export type AttentionItem = {
  readonly id: string;
  readonly tone: Tone;
  /** Split into runs so the emphasised figure stays inside the sentence. */
  readonly parts: readonly AttentionRun[];
};

function overLimitParts(t: Translate, 
  item: BudgetAttentionRecord,
  currency: CurrencyCode,
): readonly AttentionRun[] {
  return [
    { text: t("{categoryName} is ", { categoryName: item.categoryName }) },
    { text: t("{remaining} over", { remaining: formatMoney(item.remaining, currency) }), strong: true },
    { text: t(" its limit.") },
  ];
}

function nearLimitParts(t: Translate, 
  item: BudgetAttentionRecord,
  daysLeft: number,
): readonly AttentionRun[] {
  return [
    {
      text: t("{categoryName} at {usedPercent} with {daysLeft} remaining.", { categoryName: item.categoryName, usedPercent: percentLabel(item.usedPercent), daysLeft: plural(t, daysLeft, "day") }),
    },
  ];
}

/**
 * Every budget that has reached its own alert threshold, worst first — sorted
 * and filtered by the service, wording added here.
 *
 * Nothing is truncated: a list called "needs attention" that hides an alert is
 * worse than a tall panel.
 */
function toAttention(t: Translate, 
  overview: BudgetOverviewRecord,
): readonly AttentionItem[] {
  return overview.attention.map((item) => ({
    id: `attn-${item.budgetId}`,
    tone: item.isOver ? "expense" : "warn",
    parts: item.isOver
      ? overLimitParts(t, item, overview.currency)
      : nearLimitParts(t, item, overview.daysLeft),
  }));
}

/* ── what a new budget can be ──────────────────────────────────────────── */

export type BudgetCategoryChoice = {
  readonly value: string;
  readonly label: string;
};

const DEFAULT_THRESHOLD = "80";

/**
 * The categories a budget can still be created for.
 *
 * `slug=budget` has already dropped every income category — that narrowing is
 * the backend's, and repeating it here would be a second copy of the rule. All
 * this removes is the ones already spoken for, which the options endpoint has
 * no way to know.
 */
function toChoices(
  options: readonly CategoryOption[],
  budgets: readonly BudgetRecord[],
): readonly BudgetCategoryChoice[] {
  const taken = new Set(budgets.map((budget) => budget.categoryId));

  return options
    .filter((option) => !taken.has(option.id))
    .map((option) => ({ value: option.id, label: option.name }));
}

/** A budget that does not exist yet, for the category offered first. */
function blankDraft(
  choices: readonly BudgetCategoryChoice[],
  currency: CurrencyCode,
): BudgetDraft | null {
  const [first] = choices;
  if (!first) {
    return null;
  }

  return {
    id: "",
    categoryId: first.value,
    label: first.label,
    limit: "",
    currency,
    threshold: DEFAULT_THRESHOLD,
    isCustomThreshold: false,
    carriedOver: 0,
    rollover: false,
    isFixed: false,
  };
}

/* ── the screen ────────────────────────────────────────────────────────── */

export type BudgetsScreen = {
  readonly rows: readonly BudgetRow[];
  readonly allocation: Allocation;
  readonly shares: readonly ShareItem[];
  readonly attention: readonly AttentionItem[];
  readonly categories: readonly BudgetCategoryChoice[];
  /** Null when there is no free category to start one against. */
  readonly draft: BudgetDraft | null;
  /** Why the "New budget" panel is offering nothing, when it is offering nothing. */
  readonly emptyNote: string;
  readonly subtitle: string;
  /** What went wrong, when the API could not answer at all. */
  readonly error: string;
};

function emptyAllocation(t: Translate): Allocation {
  return {
    total: formatMoney(0, DEFAULT_CURRENCY),
    categoryCount: t("across no categories yet"),
    carriedNote: "",
    spent: formatMoney(0, DEFAULT_CURRENCY),
    percentLabel: t("{usedPercent} of {basis}", {
      usedPercent: percentLabel(0),
      basis: t("allocation"),
    }),
    remainingNote: t("{totalLeft} unspent", {
      totalLeft: formatMoney(0, DEFAULT_CURRENCY),
    }),
    cycleNote: "",
    paceNote: "",
    paceTone: "muted",
    isOver: false,
    uncountedNote: "",
  };
}

const ALL_TAKEN_NOTE =
  "Every category a transaction can be filed under already has a budget.";
const OPTIONS_UNREADABLE_NOTE =
  "The category list could not be read, so a new budget cannot be started right now.";

function emptyScreen(t: Translate, error: string): BudgetsScreen {
  return {
    rows: [],
    allocation: emptyAllocation(t),
    shares: [],
    attention: [],
    categories: [],
    draft: null,
    emptyNote: t(OPTIONS_UNREADABLE_NOTE),
    subtitle: t("No budgets could be read"),
    error,
  };
}

/** "6 category budgets · alerts from 75% of limit" — the screen's subtitle. */
function subtitleOf(t: Translate, budgets: readonly BudgetRecord[]): string {
  const count = t("{count} budgeted", { count: plural(t, budgets.length, "category", "categories") });
  const alerting = budgets.filter((budget) => !budget.isFixed);
  if (alerting.length === 0) {
    return t("{count} · no alert thresholds set", { count });
  }

  const lowest = Math.min(
    ...alerting.map((budget) => budget.alertThresholdPercent),
  );
  return t("{count} · alerts from {lowest} of limit", { count, lowest: percentLabel(lowest) });
}

/**
 * Both calls, together.
 *
 * A failure on either empties the whole screen rather than drawing the cards
 * under a header that could not be read: the panel states the sum of the rows
 * below it, so half of that pair is a screen that is only half true.
 *
 * The options call is the exception — it feeds only the "New budget" panel, so
 * when it alone fails the budgets that exist are still worth reading, and the
 * panel says why it is offering nothing.
 */
export async function getBudgetsScreen(): Promise<BudgetsScreen> {
  const t = await getT();
  const accessToken = await requireAccessToken();
  const [listed, overview, options] = await Promise.all([
    listBudgets(accessToken),
    fetchBudgetOverview(accessToken),
    fetchCategoryOptions(accessToken, "expense"),
  ]);

  if (!listed.ok) {
    return emptyScreen(t, errorText(t, listed.error));
  }
  if (!overview.ok) {
    return emptyScreen(t, errorText(t, overview.error));
  }

  const choices = options.ok ? toChoices(options.data, listed.data) : [];
  const emptyNote = options.ok ? t(ALL_TAKEN_NOTE) : t(OPTIONS_UNREADABLE_NOTE);

  return {
    rows: listed.data.map((item) => toRow(t, item)),
    allocation: toAllocation(t, overview.data),
    shares: toShares(overview.data),
    attention: toAttention(t, overview.data),
    categories: choices,
    draft: blankDraft(choices, overview.data.currency),
    emptyNote,
    subtitle: subtitleOf(t, listed.data),
    error: "",
  };
}

/* ── the other two screens that print these rows ───────────────────────── */

/**
 * The cards alone, for the screens that show a few of them beside something
 * else. The overview is not fetched: neither states a total, so neither needs
 * the panel that owns one.
 *
 * An unreachable API leaves the panel empty rather than taking the page down
 * with it — on the dashboard and in the app shell, budgets are one block among
 * several, not the reason the page was opened.
 */
async function budgetRows(t: Translate): Promise<readonly BudgetRow[]> {
  const accessToken = await requireAccessToken();
  const listed = await listBudgets(accessToken);
  return listed.ok ? listed.data.map((item) => toRow(t, item)) : [];
}

export async function getBudgets(): Promise<readonly BudgetRow[]> {
  const t = await getT();
  return budgetRows(t);
}

/** The dashboard's Budgets panel shows the first five. */
const DASHBOARD_BUDGET_COUNT = 5;

export async function getBudgetsPreview(): Promise<readonly BudgetRow[]> {
  const t = await getT();
  return (await budgetRows(t)).slice(0, DASHBOARD_BUDGET_COUNT);
}
