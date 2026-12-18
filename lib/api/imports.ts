import { apiRequest, withParsed } from "@/lib/api/client";
import {
  isRecord,
  readBoolean,
  readEnum,
  readNumber,
  readString,
} from "@/lib/api/parse";
import { CURRENCY_ORDER } from "@/lib/wallet-fields";
import type { ApiResult } from "@/types/api";
import type {
  ImportColumn,
  ImportMapping,
  ImportMatch,
  ImportPreview,
  ImportRow,
} from "@/types/import";
import type { CategoryKind } from "@/types/ledger";

/**
 * The two halves of importing a statement. The preview reads the file and saves
 * nothing; the import takes back only the rows that were kept, all or none.
 */

const PREVIEW = "/transactions/import/preview";
const IMPORT = "/transactions/import";

const ROW_KINDS: readonly CategoryKind[] = ["expense", "income"];
const MATCHES: readonly ImportMatch[] = ["", "transaction", "transfer"];

/** The backend's own way of saying a part has no column. */
const NO_COLUMN = -1;

function parseList<T>(raw: unknown, parse: (entry: unknown) => T | null): readonly T[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map(parse).filter((entry): entry is T => entry !== null);
}

function parseColumn(raw: unknown): ImportColumn | null {
  if (!isRecord(raw)) {
    return null;
  }
  return {
    index: readNumber(raw, "index") ?? 0,
    header: readString(raw, "header") ?? "",
    sample: readString(raw, "sample") ?? "",
  };
}

function parseMapping(raw: unknown): ImportMapping {
  const source = isRecord(raw) ? raw : {};
  const column = (key: string): number => readNumber(source, key) ?? NO_COLUMN;
  return {
    date: column("date"),
    description: column("description"),
    amount: column("amount"),
    debit: column("debit"),
    credit: column("credit"),
    direction: column("direction"),
    category: column("category"),
  };
}

function parseRow(raw: unknown): ImportRow | null {
  if (!isRecord(raw)) {
    return null;
  }
  return {
    line: readNumber(raw, "line") ?? 0,
    name: readString(raw, "name") ?? "",
    note: readString(raw, "note") ?? "",
    type: readEnum(raw, "type", ROW_KINDS, "expense"),
    amount: readNumber(raw, "amount") ?? 0,
    occurredAt: readString(raw, "occurred_at") ?? "",
    categoryId: readString(raw, "category_id") ?? "",
    match: readEnum(raw, "match", MATCHES, ""),
    matchName: readString(raw, "match_name") ?? "",
  };
}

function parsePreview(raw: unknown): ImportPreview | null {
  if (!isRecord(raw)) {
    return null;
  }
  return {
    walletName: readString(raw, "wallet_name") ?? "",
    currency: readEnum(raw, "currency", CURRENCY_ORDER, "IDR"),
    balanceStatedAt: readString(raw, "balance_stated_at") ?? "",
    columns: parseList(raw.columns, parseColumn),
    mapping: parseMapping(raw.mapping),
    needsMapping: readBoolean(raw, "needs_mapping"),
    directionUnknown: readBoolean(raw, "direction_unknown"),
    rows: parseList(raw.rows, parseRow),
    skippedLines: readNumber(raw, "skipped_lines") ?? 0,
  };
}

export type PreviewImportInput = {
  readonly walletId: string;
  readonly content: string;
  /** `null` has the columns recognised. */
  readonly mapping: ImportMapping | null;
  readonly unsignedIsIncome: boolean;
};

/** POST /transactions/import/preview */
export async function previewImport(
  accessToken: string,
  input: PreviewImportInput,
): Promise<ApiResult<ImportPreview>> {
  return withParsed(
    await apiRequest({
      path: PREVIEW,
      method: "POST",
      accessToken,
      body: {
        wallet_id: input.walletId,
        content: input.content,
        ...(input.mapping ? { mapping: input.mapping } : {}),
        unsigned_is_income: input.unsignedIsIncome,
      },
    }),
    parsePreview,
  );
}

export type ImportEntryInput = {
  readonly categoryId: string;
  readonly name: string;
  readonly note: string;
  readonly amount: number;
  readonly occurredAt: string;
};

/** POST /transactions/import — answers how many rows were saved. */
export async function importTransactions(
  accessToken: string,
  walletId: string,
  entries: readonly ImportEntryInput[],
): Promise<ApiResult<{ readonly imported: number }>> {
  return withParsed(
    await apiRequest({
      path: IMPORT,
      method: "POST",
      accessToken,
      body: {
        wallet_id: walletId,
        rows: entries.map((entry) => ({
          category_id: entry.categoryId,
          name: entry.name,
          note: entry.note,
          amount: entry.amount,
          occurred_at: entry.occurredAt,
        })),
      },
    }),
    (raw) => (isRecord(raw) ? { imported: readNumber(raw, "imported") ?? 0 } : null),
  );
}
