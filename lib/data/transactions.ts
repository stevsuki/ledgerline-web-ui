import type { IconKey } from "@/lib/icon-choice";
import { fetchCategoryOptions, listCategories } from "@/lib/api/categories";
import {
  listFrequentTransactions,
  listTransactions,
  type TransactionFilterQuery,
  type TransactionGroupRecord,
  type TransactionItemRecord,
  type TransactionSummaryRecord,
} from "@/lib/api/transactions";
import { fetchWalletOptions } from "@/lib/api/wallets";
import { requireAccessToken } from "@/lib/auth/session";
import { CATEGORIES } from "@/lib/data/categories";
import {
  JAKARTA_OFFSET,
  addDays,
  clockTimeOf,
  formatDayHeading,
  isoDayOf,
  parseIsoDate,
  startOfMonth,
  todayInJakarta,
  toIsoDate,
} from "@/lib/dates";
import { pagedFromTotal, type Paged } from "@/lib/pagination";
import { readOption, readText, type RawSearchParams } from "@/lib/search-params";
import {
  DEFAULT_CURRENCY,
  formatFigure,
  formatMoney,
  formatSignedMoney,
  formatSignedSums,
  formatSums,
} from "@/lib/format";
import type {
  CategoryChoice,
  CategoryKind,
  CurrencyCode,
  FrequentEntry,
  LedgerDay,
  LedgerItem,
  MiniStat,
  MoneySum,
  RecentEntry,
  TransactionDraft,
  WalletChoice,
} from "@/types/ledger";
import type { Translate } from "@/lib/i18n/translate";
import { getT } from "@/lib/i18n/server";
import { plural } from "@/lib/i18n/plural";
import { errorText } from "@/lib/auth/form-state";

/** The artboard's wallet tiles, by name; anything else gets the generic wallet. */
const WALLET_ICON_BY_NAME: Readonly<Record<string, IconKey>> = {
  "BCA Payroll": "bank",
  "BCA Card": "card",
  GoPay: "phone",
  Cash: "cash",
  "Wise USD": "globe",
};

/** The preset a link from the dashboard lands on; its panels all count the month. */
export const THIS_MONTH = "This month";

export const RANGE_FILTER_OPTIONS = [
  THIS_MONTH,
  "Last 90 days",
  "Year to date",
  "All time",
] as const;

export type RangeFilter = (typeof RANGE_FILTER_OPTIONS)[number];

/**
 * The type filter, replacing the artboard's amount buckets: the backend filters
 * by direction (`income` | `expense`), and "" is every type. The value is the
 * one the API takes; the label is what the select shows.
 */
export const TYPE_FILTER_OPTIONS: readonly {
  readonly value: string;
  readonly label: string;
}[] = [
  { value: "", label: "Any type" },
  { value: "income", label: "Income" },
  { value: "expense", label: "Expense" },
];

export type TypeFilter = "" | "income" | "expense";

export const TYPE_FILTER_VALUES: readonly TypeFilter[] = ["", "income", "expense"];

export const TRANSACTION_PAGE_SIZES = [10, 25, 50] as const;

/* ── the filter dropdowns, read live from the API ──────────────────────── */

export type FilterOption = { readonly value: string; readonly label: string };

export type TransactionFilterOptions = {
  readonly categories: readonly FilterOption[];
  readonly wallets: readonly FilterOption[];
};

/** The sentinel row every dropdown opens on: no filter at all. */
const ALL_CATEGORIES: FilterOption = { value: "", label: "All categories" };
const ALL_WALLETS: FilterOption = { value: "", label: "All wallets" };

function toFilterOption(option: {
  readonly id: string;
  readonly name: string;
}): FilterOption {
  return { value: option.id, label: option.name };
}

/**
 * The category and wallet options the filter bar offers, each posting an id.
 * Read from the same endpoints the rest of the app uses — `?slug=filter` for
 * categories, `/wallets/options` for wallets — so a category or wallet added
 * elsewhere is filterable at once. Either failing degrades to just its "All"
 * row rather than emptying the bar.
 */
/*
Read from `/categories` rather than from the options endpoint, unlike the sheet
below.

Both endpoints mix in the shared master rows, which is right for a picker —
those are categories the account could file something against. It is wrong here:
narrowing the ledger to a category nothing has ever been filed under can only
ever return nothing, and a filter guaranteed to come back empty is not a filter.
You narrow by what you have, and pick from what you could have, so the shared
half is dropped on the way through.
*/
export async function getTransactionFilterOptions(): Promise<TransactionFilterOptions> {
  const t = await getT();
  const accessToken = await requireAccessToken();
  const [categories, wallets] = await Promise.all([
    listCategories(accessToken),
    fetchWalletOptions(accessToken),
  ]);

  const owned = categories.ok
    ? categories.data.filter((record) => record.isOwn)
    : [];

  return {
    categories: [{ ...ALL_CATEGORIES, label: t(ALL_CATEGORIES.label) }, ...owned.map(toFilterOption)],
    wallets: [{ ...ALL_WALLETS, label: t(ALL_WALLETS.label) }, ...(wallets.ok ? wallets.data.map(toFilterOption) : [])],
  };
}

/* ── the add-transaction sheet's selects ───────────────────────────────── */

export type TransactionComposer = {
  readonly categories: readonly CategoryChoice[];
  readonly wallets: readonly WalletChoice[];
  /** What this account logs again and again, for the blank sheet's shortcuts. */
  readonly frequent: readonly FrequentEntry[];
};

/** A template, not a copy: blank id, day and time, so it is recorded as of now. */
export function logAgainDraft(draft: TransactionDraft): TransactionDraft {
  return { ...draft, id: "", date: "", time: "", occurredAt: "" };
}

function toFrequent(record: TransactionItemRecord): FrequentEntry {
  return {
    id: record.id,
    name: record.name,
    amount: formatSignedMoney(record.amount, record.currency),
    meta: `${record.categoryName} · ${record.walletName}`,
    draft: logAgainDraft(toDraft(record)),
  };
}

/**
 * The categories and wallets the add-transaction sheet posts by id.
 *
 * The options endpoint, not `/categories`: an account owns nothing until it
 * files something, so the plain list is empty on a fresh account and the select
 * would have nothing in it. What comes back is the account's own categories plus
 * the shared master rows it has not taken up — and the backend turns whichever
 * id is posted back into a category the account owns.
 *
 * A category states its direction too: the backend refuses an income filed under
 * an expense category, so the sheet offers the matching half. A wallet states its
 * currency, because an entry is always written in its wallet's.
 */
export async function getTransactionComposer(): Promise<TransactionComposer> {
  const accessToken = await requireAccessToken();
  const [categories, wallets, frequent] = await Promise.all([
    fetchCategoryOptions(accessToken),
    fetchWalletOptions(accessToken),
    listFrequentTransactions(accessToken),
  ]);

  return {
    categories: categories.ok ? categories.data : [],
    wallets: wallets.ok ? wallets.data : [],
    frequent: frequent.ok ? frequent.data.map(toFrequent) : [],
  };
}

/* ── the query the screen runs ─────────────────────────────────────────── */

export type TransactionFilters = {
  readonly query: string;
  /** A category id, or "" for every category. */
  readonly category: string;
  readonly wallet: string;
  readonly type: TypeFilter;
  readonly range: RangeFilter;
  readonly page: number;
  readonly size: number;
};

/**
 * The bar's params, each held to what it may be. The category and wallet lists
 * are read live, so a stale id narrows nothing rather than failing the read.
 */
export function readLedgerFilters(
  params: RawSearchParams,
  options: TransactionFilterOptions,
): Omit<TransactionFilters, "page" | "size"> {
  return {
    query: readText(params, "q"),
    category: readOption(
      params,
      "category",
      options.categories.map((option) => option.value),
    ),
    wallet: readOption(
      params,
      "wallet",
      options.wallets.map((option) => option.value),
    ),
    type: readOption(params, "type", TYPE_FILTER_VALUES),
    range: readOption(params, "range", RANGE_FILTER_OPTIONS),
  };
}

const YEAR_START_SUFFIX = "-01-01";
/** "Last 90 days" is today and the 89 days before it, inclusive. */
const LAST_90_LOOKBACK = 89;

/** A preset range, resolved to the RFC3339 bounds the backend filters on. */
function rangeBounds(range: RangeFilter): {
  readonly from: string;
  readonly to: string;
} {
  const today = todayInJakarta();
  const parsed = parseIsoDate(today);
  if (!parsed || range === "All time") {
    return { from: "", to: "" };
  }

  let fromDay: string;
  if (range === THIS_MONTH) {
    fromDay = toIsoDate(startOfMonth(parsed));
  } else if (range === "Year to date") {
    fromDay = `${today.slice(0, 4)}${YEAR_START_SUFFIX}`;
  } else {
    fromDay = toIsoDate(addDays(parsed, -LAST_90_LOOKBACK));
  }

  return {
    from: `${fromDay}T00:00:00${JAKARTA_OFFSET}`,
    to: `${today}T23:59:59${JAKARTA_OFFSET}`,
  };
}

/** The bar's filters as the API reads them — one answer for the list and the file. */
export function ledgerQuery(
  filters: Omit<TransactionFilters, "page" | "size">,
): TransactionFilterQuery {
  const bounds = rangeBounds(filters.range);
  return {
    search: filters.query,
    category: filters.category,
    wallet: filters.wallet,
    type: filters.type,
    occurredFrom: bounds.from,
    occurredTo: bounds.to,
  };
}

/* ── resolving a row's icons from its live names ────────────────────────── */

/**
 * A live category name to the tile the artboard drew it with, when the account
 * is still on one of the seven seeded names; otherwise its direction's tile.
 * The list endpoint states the name, not the icon, so the icon is resolved here.
 */
const CATEGORY_ICON_BY_LABEL: Readonly<Record<string, IconKey>> =
  Object.fromEntries(
    Object.values(CATEGORIES).map((category): [string, IconKey] => [
      category.label.toLowerCase(),
      category.icon,
    ]),
  );

const INCOME_ICON: IconKey = "bank";
const EXPENSE_ICON: IconKey = "bag";

function categoryIconFor(name: string, type: CategoryKind): IconKey {
  return (
    CATEGORY_ICON_BY_LABEL[name.toLowerCase()] ??
    (type === "income" ? INCOME_ICON : EXPENSE_ICON)
  );
}

const FALLBACK_WALLET_ICON: IconKey = "wallet";

function walletIconFor(name: string): IconKey {
  return WALLET_ICON_BY_NAME[name] ?? FALLBACK_WALLET_ICON;
}

function toDraft(record: TransactionItemRecord): TransactionDraft {
  return {
    id: record.id,
    categoryId: record.categoryId,
    walletId: record.walletId,
    type: record.type,
    // The direction is a control of its own, so the field holds a magnitude.
    amount: formatFigure(Math.abs(record.amount), record.currency),
    currency: record.currency,
    name: record.name,
    note: record.note,
    date: isoDayOf(record.occurredAt),
    time: clockTimeOf(record.occurredAt),
    occurredAt: record.occurredAt,
  };
}

function toItem(record: TransactionItemRecord): LedgerItem {
  // The pencil opens a filled-in sheet without reading the row a second time:
  // the list already stated every field the form edits.
  const draft = toDraft(record);
  return {
    id: record.id,
    name: record.name,
    note: record.note,
    categoryName: record.categoryName,
    categoryIcon: categoryIconFor(record.categoryName, record.type),
    walletName: record.walletName,
    walletIcon: walletIconFor(record.walletName),
    amount: record.amount,
    currency: record.currency,
    draft,
    again: logAgainDraft(draft),
  };
}

/** A day's net per currency, folded from its own rows, base currency first. */
function netOf(
  items: readonly TransactionItemRecord[],
  base: CurrencyCode,
): readonly MoneySum[] {
  const byCurrency = new Map<CurrencyCode, number>();
  for (const item of items) {
    byCurrency.set(item.currency, (byCurrency.get(item.currency) ?? 0) + item.amount);
  }

  const sums: MoneySum[] = [...byCurrency].map(([currency, amount]) => ({
    currency,
    amount,
  }));
  return [
    ...sums.filter((sum) => sum.currency === base),
    ...sums.filter((sum) => sum.currency !== base),
  ];
}

function toDay(t: Translate, group: TransactionGroupRecord, base: CurrencyCode): LedgerDay {
  return {
    day: formatDayHeading(t, isoDayOf(group.occurredAt)),
    net: netOf(group.items, base),
    items: group.items.map(toItem),
  };
}

/* ── the stats strip, from the backend's summary ───────────────────────── */

const UNCONVERTED = "unconverted";

/** Only the currencies the headline cannot state reach the summary's list. */
function unsignedNote(t: Translate, sums: readonly MoneySum[]): string | undefined {
  return sums.length === 0
    ? undefined
    : t("Plus {sums}, {unconverted}", {
        sums: formatSums(sums),
        unconverted: t(UNCONVERTED),
      });
}

function signedNote(t: Translate, sums: readonly MoneySum[]): string | undefined {
  return sums.length === 0
    ? undefined
    : `${formatSignedSums(sums)}, ${t(UNCONVERTED)}`;
}

function shownNote(t: Translate, summary: TransactionSummaryRecord): string | undefined {
  return summary.otherEntries === 0
    ? undefined
    : t("{otherEntries} not in {baseCurrency}", { otherEntries: summary.otherEntries, baseCurrency: summary.baseCurrency });
}

function buildStats(t: Translate, 
  summary: TransactionSummaryRecord,
  total: number,
): readonly MiniStat[] {
  const base = summary.baseCurrency;
  const moneyIn = summary.byCurrency.map((row) => ({
    currency: row.currency,
    amount: row.moneyIn,
  }));
  const moneyOut = summary.byCurrency.map((row) => ({
    currency: row.currency,
    amount: row.moneyOut,
  }));
  const net = summary.byCurrency.map((row) => ({
    currency: row.currency,
    amount: row.net,
  }));

  return [
    {
      id: "shown",
      label: t("Shown"),
      value: plural(t, total, "entry", "entries"),
      tone: "text",
      note: shownNote(t, summary),
    },
    {
      id: "in",
      label: t("Money in"),
      value: formatMoney(summary.moneyIn, base),
      tone: "income",
      note: unsignedNote(t, moneyIn),
    },
    {
      id: "out",
      label: t("Money out"),
      value: formatMoney(summary.moneyOut, base),
      tone: "expense",
      note: unsignedNote(t, moneyOut),
    },
    {
      id: "net",
      label: t("Net"),
      value: formatSignedMoney(summary.net, base),
      tone: summary.net >= 0 ? "income" : "expense",
      note: signedNote(t, net),
    },
  ];
}

/** The zeroed strip a screen shows when the API could not answer at all. */
function emptyStats(t: Translate): readonly MiniStat[] {
  return buildStats(t, 
    {
      baseCurrency: DEFAULT_CURRENCY,
      moneyIn: 0,
      moneyOut: 0,
      net: 0,
      otherEntries: 0,
      byCurrency: [],
    },
    0,
  );
}

/* ── the screen ────────────────────────────────────────────────────────── */

export type LedgerScreen = {
  /** "41 entries · this month" — the list's own count, never a fixture's. */
  readonly subtitle: string;
  readonly groups: readonly LedgerDay[];
  readonly stats: readonly MiniStat[];
  readonly page: Paged<LedgerItem>;
  readonly isEmpty: boolean;
  /** Why the screen is empty, when the API could not answer at all. */
  readonly error: string;
};

/**
 * The transactions screen, served from `ledgerline-backend`. The list is
 * grouped and summed in SQL, so the rows, the day nets and the four stats are
 * all one read — nothing is re-derived here that the backend already stated.
 */
export async function getTransactions(
  filters: TransactionFilters,
): Promise<LedgerScreen> {
  const t = await getT();
  const accessToken = await requireAccessToken();
  const result = await listTransactions(accessToken, {
    ...ledgerQuery(filters),
    page: filters.page,
    perPage: filters.size,
  });

  if (!result.ok) {
    return {
      subtitle: t("The ledger could not be read"),
      groups: [],
      stats: emptyStats(t),
      page: pagedFromTotal<LedgerItem>([], filters.page, filters.size, 0),
      isEmpty: true,
      error: errorText(t, result.error),
    };
  }

  const total = result.meta?.totalItems ?? 0;
  const items = result.data.groups.flatMap((group) => group.items.map(toItem));

  const base = result.data.summary.baseCurrency;

  return {
    subtitle: `${plural(t, total, "entry", "entries")} · ${t(filters.range).toLowerCase()}`,
    groups: result.data.groups.map((group) => toDay(t, group, base)),
    stats: buildStats(t, result.data.summary, total),
    page: pagedFromTotal(items, filters.page, filters.size, total),
    isEmpty: total === 0,
    error: "",
  };
}

/* ── the dashboard's recent panel ──────────────────────────────────────── */

const RECENT_COUNT = 7;

export type RecentTransactions = {
  readonly items: readonly RecentEntry[];
  /** Why the panel is empty, when the API could not answer at all. */
  readonly error: string;
};

/** "Wednesday, 27 August" without the weekday — the row already has the month. */
function dayLabelOf(t: Translate, occurredAt: string): string {
  const [, label = ""] = formatDayHeading(t, isoDayOf(occurredAt)).split(", ");
  return label;
}

/**
 * The newest seven entries, unfiltered.
 *
 * No date bound is sent: the panel answers "what was recorded last", which an
 * account that has not spent this month still has an answer to. That also makes
 * an empty result mean exactly one thing — nothing has ever been recorded — so
 * the setup checklist can tick its last step from it.
 */
export async function getRecentTransactions(): Promise<RecentTransactions> {
  const t = await getT();
  const accessToken = await requireAccessToken();
  const result = await listTransactions(accessToken, {
    search: "",
    category: "",
    wallet: "",
    type: "",
    occurredFrom: "",
    occurredTo: "",
    page: 1,
    perPage: RECENT_COUNT,
  });

  if (!result.ok) {
    return { items: [], error: errorText(t, result.error) };
  }

  const items = result.data.groups.flatMap((group) =>
    group.items.map((item) => ({
      ...toItem(item),
      dayLabel: dayLabelOf(t, group.occurredAt),
    })),
  );
  return { items: items.slice(0, RECENT_COUNT), error: "" };
}
