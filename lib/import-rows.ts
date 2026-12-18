import type { ImportEntryInput } from "@/lib/api/imports";
import type { ImportPreview, ImportRow } from "@/types/import";
import type { CategoryKind } from "@/types/ledger";

/** A statement row while it is being reviewed: the proposal, plus what was decided. */
export type ReviewRow = ImportRow & { readonly isKept: boolean };

/** A row that looks already recorded opens unticked: importing it again is the mistake to avoid. */
export function toReviewRows(preview: ImportPreview): readonly ReviewRow[] {
  return preview.rows.map((row) => ({ ...row, isKept: row.match === "" }));
}

export function needsCategory(row: ReviewRow): boolean {
  return row.isKept && row.categoryId === "";
}

export const REVIEW_VIEWS = ["all", "category", "recorded"] as const;

export type ReviewView = (typeof REVIEW_VIEWS)[number];

export function rowsIn(
  rows: readonly ReviewRow[],
  view: ReviewView,
): readonly ReviewRow[] {
  if (view === "category") {
    return rows.filter(needsCategory);
  }
  return view === "recorded" ? rows.filter((row) => row.match !== "") : rows;
}

export type ReviewTotals = {
  readonly kept: number;
  readonly moneyIn: number;
  readonly moneyOut: number;
  readonly uncategorised: Readonly<Record<CategoryKind, number>>;
  /** Kept rows already inside the wallet's stated balance. */
  readonly beforeBalance: number;
};

/** What pressing Import would do, counted over the kept rows alone. */
export function totalsOf(
  rows: readonly ReviewRow[],
  balanceStatedAt: string,
): ReviewTotals {
  const statedAt = Date.parse(balanceStatedAt);
  const uncategorised: Record<CategoryKind, number> = { expense: 0, income: 0 };
  let kept = 0;
  let moneyIn = 0;
  let moneyOut = 0;
  let beforeBalance = 0;

  for (const row of rows) {
    if (!row.isKept) {
      continue;
    }
    kept += 1;
    if (row.amount > 0) {
      moneyIn += row.amount;
    } else {
      moneyOut += row.amount;
    }
    if (needsCategory(row)) {
      uncategorised[row.type] += 1;
    }
    if (Date.parse(row.occurredAt) <= statedAt) {
      beforeBalance += 1;
    }
  }
  return { kept, moneyIn, moneyOut, uncategorised, beforeBalance };
}

export function toEntries(rows: readonly ReviewRow[]): readonly ImportEntryInput[] {
  return rows
    .filter((row) => row.isKept)
    .map((row) => ({
      categoryId: row.categoryId,
      name: row.name.trim(),
      note: row.note,
      amount: row.amount,
      occurredAt: row.occurredAt,
    }));
}
