import type { IconKey } from "@/lib/icon-choice";

/** Semantic colour roles from the artboard, resolved to a token by `toneClass`. */
export type Tone = "text" | "muted" | "income" | "expense" | "warn" | "accent";

/** The seven-step categorical ramp, in category order. */
export type RampStep = "c1" | "c2" | "c3" | "c4" | "c5" | "c6" | "c7";

/** A colour somebody chose for themselves, as `#rrggbb`. */
export type HexColor = `#${string}`;

/**
 * What a record is painted with: a step of the theme's ramp, or a colour of
 * its own. A step follows the theme; a hex is the same in light and dark.
 */
export type ColorKey = RampStep | HexColor;

export type CategoryKey =
  | "housing"
  | "food"
  | "transport"
  | "subs"
  | "utilities"
  | "health"
  | "other"
  | "income";

export type Category = {
  readonly key: CategoryKey;
  readonly label: string;
  readonly icon: IconKey;
};

/**
 * Which way a category runs. It is not cosmetic: only a spending category can
 * be budgeted, and only a spending category takes a step of the seven-colour
 * ramp — income is where money comes from, not somewhere it goes.
 */
export type CategoryKind = "expense" | "income";

/**
 * A total in one currency. Anywhere several rows are summed, the answer is a
 * list of these rather than a single number: with no exchange rate to hand,
 * adding across currencies is a guess, which is the same reason the wallets
 * summary states its headline in one currency and lists the rest beneath.
 */
export type MoneySum = {
  readonly currency: CurrencyCode;
  readonly amount: number;
};

/**
 * A row as the add/edit sheet holds it: ids rather than names, and the figure
 * and the stamp already split into the fields that edit them.
 *
 * The list prints names because a name is what a reader recognises; the sheet
 * posts ids because an id is what the backend takes. Carrying both off one read
 * is what lets the pencil open a filled-in form without fetching the row again.
 */
export type TransactionDraft = {
  readonly id: string;
  readonly categoryId: string;
  readonly walletId: string;
  readonly type: CategoryKind;
  /** The magnitude as the amount field holds it: grouped, and never signed. */
  readonly amount: string;
  /** What `amount` is written in: the currency of the wallet it was filed against. */
  readonly currency: CurrencyCode;
  readonly name: string;
  readonly note: string;
  /** The Jakarta day, and the Jakarta clock time on it. Blank means now. */
  readonly date: string;
  readonly time: string;
  /** The stamp those two were read from, so saving an edit keeps its seconds. */
  readonly occurredAt: string;
};

/** A transfer as the same sheet holds it. */
export type TransferDraft = {
  readonly id: string;
  readonly fromWalletId: string;
  readonly toWalletId: string;
  readonly amountOut: string;
  /** Blank within one currency, where it is the same figure. */
  readonly amountIn: string;
  readonly note: string;
  readonly date: string;
  readonly time: string;
  readonly occurredAt: string;
};

/** A row of the wallets screen's transfer list. */
export type TransferItem = {
  readonly id: string;
  /** "BCA → GoPay" */
  readonly route: string;
  /** "12 Sep 2026 · Top up" */
  readonly meta: string;
  readonly amount: string;
  /** What arrived, when the two wallets hold different currencies; otherwise "". */
  readonly received: string;
  readonly draft: TransferDraft;
};

/** A wallet as the sheet offers it: what it posts, and what it is kept in. */
export type WalletChoice = {
  readonly id: string;
  readonly name: string;
  readonly currency: CurrencyCode;
};

/** A category as the sheet offers it; it files only its own direction. */
export type CategoryChoice = {
  readonly id: string;
  readonly name: string;
  readonly kind: CategoryKind;
};

/** An entry this account records again and again, one tap from being logged. */
export type FrequentEntry = {
  readonly id: string;
  readonly name: string;
  /** "− Rp25.000" */
  readonly amount: string;
  /** "Food & Drink · GoPay" */
  readonly meta: string;
  readonly draft: TransactionDraft;
};

export type LedgerItem = {
  readonly id: string;
  readonly name: string;
  readonly note: string;
  readonly categoryName: string;
  readonly categoryIcon: IconKey;
  readonly walletName: string;
  readonly walletIcon: IconKey;
  /** Negative is money out. */
  readonly amount: number;
  readonly currency: CurrencyCode;
  /** The same row, as the sheet would edit it. */
  readonly draft: TransactionDraft;
  /** The same row as a template for a new one, dated now. */
  readonly again: TransactionDraft;
};

/**
 * A row of the dashboard's "Recent transactions": a ledger row, plus the day it
 * fell on. The panel lists across days, so each row carries its own.
 */
export type RecentEntry = LedgerItem & { readonly dayLabel: string };

/** One day of the live ledger: the API's group, resolved for print. */
export type LedgerDay = {
  readonly day: string;
  readonly net: readonly MoneySum[];
  readonly items: readonly LedgerItem[];
};

/** What kind of thing the wallet is. Drives its label, and the card-only fields. */
export type WalletKind = "bank" | "ewallet" | "card" | "cash";

/**
 * Currencies a wallet may be kept in. Nothing here fetches an exchange rate, so
 * a total never crosses one — each currency is summed on its own.
 */
export type CurrencyCode = "IDR" | "USD" | "SGD";

/*
 * A wallet as it is stored has no type here any more: it is `WalletRecord` in
 * `lib/api/wallets.ts`, narrowed straight off the API. What stays below is what
 * the screen renders — figures already formatted for print.
 */

/** One choice in a select: a stored code, and the words shown for it. */
export type SelectChoice = {
  readonly value: string;
  readonly label: string;
};

/**
 * A wallet as the editor edits it: every figure is a string, because that is
 * what a text field holds. Nothing syncs, so this is also the only way a
 * balance ever changes.
 */
export type WalletDraft = {
  readonly id: string;
  readonly name: string;
  readonly kind: WalletKind;
  readonly icon: IconKey;
  readonly currency: CurrencyCode;
  readonly reference: string;
  /** Grouped the Indonesian way, with a plain hyphen so it can be typed over. */
  readonly balance: string;
  /** Cards only. Blank on everything else. */
  readonly creditLimit: string;
  /** Cards only, as a day of the month. Blank on everything else. */
  readonly dueDay: string;
  readonly includeInTotal: boolean;
  /** "6 days ago" — how stale the figure is, since nothing refreshes it. */
  readonly updatedSince: string;
};

/** One wallet card, with every figure already formatted for print. */
export type WalletCard = {
  readonly id: string;
  readonly name: string;
  readonly icon: IconKey;
  readonly currency: CurrencyCode;
  readonly meta: string;
  readonly balance: string;
  readonly sub: string;
  readonly isNegative: boolean;
  /** The colour its share of the summary bar wears; `null` outside that bar. */
  readonly color: RampStep | null;
  /** What the edit slide-over opens with. */
  readonly draft: WalletDraft;
};

/** One wallet's share of the money held in a single currency. */
export type WalletShare = ShareItem & { readonly color: RampStep };

/** A line under the split: card debt, or a balance held in another currency. */
export type WalletSummaryRow = {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly tone: Tone;
};

export type WalletSummary = {
  /** The headline total, in the one currency it can honestly be stated in. */
  readonly total: string;
  readonly meta: string;
  readonly shares: readonly WalletShare[];
  readonly rows: readonly WalletSummaryRow[];
};

export type Insight = {
  readonly id: string;
  readonly kicker: string;
  readonly icon: IconKey;
  readonly tone: Tone;
  readonly title: string;
  readonly body: string;
};

export type CategoryRank = {
  readonly rank: string;
  readonly label: string;
  readonly value: string;
  readonly delta: string;
  readonly deltaTone: Tone;
  /** Its spend against the largest on the list, as a width. */
  readonly width: string;
  readonly color: ColorKey;
};

export type TrendPoint = {
  readonly label: string;
  readonly income: number;
  readonly expense: number;
};

export type TrendMode = "weekly" | "monthly";

/** Six months of one figure, drawn small behind the month it ends in. */
export type Sparkline = {
  readonly line: string;
  readonly area: string;
  /** Where the last month landed, as percentages from the left and the top. */
  readonly endX: number;
  readonly endY: number;
  readonly tone: Tone;
  /** Each month the line passes through, for the card to read out on hover. */
  readonly points: readonly SparkPoint[];
};

/** One month on a sparkline: where it sits in the 100×100 box, and what it was. */
export type SparkPoint = {
  readonly id: string;
  /** "Oktober 2026". */
  readonly title: string;
  /** The month's figure, already formatted. */
  readonly value: string;
  readonly x: number;
  readonly y: number;
};

/** One part of a whole, named and priced: a wallet, a budget, a category. */
export type ShareItem = {
  readonly id: string;
  readonly label: string;
  /** "Rp1.200.000", or "" where only the share itself is known. */
  readonly value: string;
  readonly percent: string;
  readonly width: string;
  readonly color: ColorKey;
};

export type SummaryStat = {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly icon: IconKey;
  readonly iconTone: Tone;
  readonly valueTone: Tone;
  readonly delta: string;
  readonly deltaTone: Tone;
  readonly deltaNote: string;
  /** Absent until there are two months to draw a line between. */
  readonly spark?: Sparkline;
  /** What the figure is made of, on the one card that totals other records. */
  readonly split?: readonly ShareItem[];
};

/** The compact three/four-up stat strip used by five different screens. */
export type MiniStat = {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly tone: Tone;
  readonly note?: string;
};

export type Bill = {
  readonly id: string;
  readonly month: string;
  readonly day: string;
  readonly name: string;
  readonly meta: string;
  readonly state: string;
  readonly amount: string;
  readonly isImminent: boolean;
};

export type BudgetAlert = {
  readonly id: string;
  readonly icon: IconKey;
  readonly tone: Tone;
  readonly title: string;
  readonly meta: string;
};

export type Reminder = {
  readonly id: string;
  readonly icon: IconKey;
  readonly tone: Tone;
  readonly title: string;
  readonly meta: string;
};
