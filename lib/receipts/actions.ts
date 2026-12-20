"use server";

import { previewImport } from "@/lib/api/imports";
import { requireAccessToken, requireProfile } from "@/lib/auth/session";
import { askGroq, type GroqAnswer } from "@/lib/receipts/groq";
import type { ReceiptReading } from "@/lib/receipts/parse";

const PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
const MAX_PHOTO_CHARACTERS = 4_000_000;

/** Sends the scan to Groq. Only ever called from a button that says so. */
export async function readWithGroqAction(photo: string): Promise<GroqAnswer> {
  // Asked of the API, not read off the cookie: the free quota is shared by the
  // whole app, and any cookie at all would otherwise be enough to spend it.
  await requireProfile();
  if (typeof photo !== "string" || photo.length > MAX_PHOTO_CHARACTERS || !PHOTO.test(photo)) {
    return { ok: false, reason: "unreadable" };
  }
  return askGroq(photo);
}

/** The columns of the one-line statement below, in the order it writes them. */
const COLUMNS = {
  date: 0,
  description: 1,
  amount: 2,
  debit: -1,
  credit: -1,
  direction: -1,
  category: -1,
} as const;

export type ReceiptHints = {
  /** "" when nothing suggests one. */
  readonly categoryId: string;
  /** What this wallet already has for the same day and amount, or "". */
  readonly recordedAs: string;
};

const NO_HINTS: ReceiptHints = { categoryId: "", recordedAs: "" };

/**
 * The category this would be filed under, and whether it already was: the same
 * two questions an import asks of each row, so a receipt is asked as a
 * statement of one. Nothing is saved, and no answer only means no hints.
 */
export async function hintReceiptAction(
  walletId: string,
  { merchant, total, date }: ReceiptReading,
): Promise<ReceiptHints> {
  if (!walletId || !merchant || !total || !date) {
    return NO_HINTS;
  }
  const name = merchant.replace(/[^\p{L}\p{N} .&-]+/gu, " ").trim();
  const result = await previewImport(await requireAccessToken(), {
    walletId,
    content: `date,description,amount\n${date},${name},-${total}`,
    mapping: COLUMNS,
    unsignedIsIncome: false,
  });
  const row = result.ok ? result.data.rows[0] : undefined;
  return row ? { categoryId: row.categoryId, recordedAs: row.matchName } : NO_HINTS;
}
