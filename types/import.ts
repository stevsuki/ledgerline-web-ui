import type { CategoryKind, CurrencyCode } from "@/types/ledger";

/** A bank or e-wallet statement, read into rows nobody has saved yet. */

export type ImportColumn = {
  readonly index: number;
  readonly header: string;
  /** The first value under it, so a nameless column can still be recognised. */
  readonly sample: string;
};

/** Which column each part of a row is read from, by index; -1 means none. */
export type ImportMapping = {
  readonly date: number;
  readonly description: number;
  readonly amount: number;
  readonly debit: number;
  readonly credit: number;
  readonly direction: number;
  readonly category: number;
};

/** What is already on record for the same day and amount, or "" for nothing. */
export type ImportMatch = "" | "transaction" | "transfer";

export type ImportRow = {
  readonly line: number;
  readonly name: string;
  readonly note: string;
  readonly type: CategoryKind;
  /** Signed, in the wallet's smallest unit. */
  readonly amount: number;
  readonly occurredAt: string;
  /** A guess, or "" when nothing suggests one. */
  readonly categoryId: string;
  readonly match: ImportMatch;
  readonly matchName: string;
};

export type ImportPreview = {
  readonly walletName: string;
  readonly currency: CurrencyCode;
  /** Rows dated before this are already inside the stated balance. */
  readonly balanceStatedAt: string;
  readonly columns: readonly ImportColumn[];
  readonly mapping: ImportMapping;
  /** The columns could not be told apart, so `rows` is empty until they are named. */
  readonly needsMapping: boolean;
  /** The file never says in or out, so every row was read one way. */
  readonly directionUnknown: boolean;
  readonly rows: readonly ImportRow[];
  readonly skippedLines: number;
};
