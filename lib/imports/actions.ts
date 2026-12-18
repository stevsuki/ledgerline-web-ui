"use server";

import { revalidatePath } from "next/cache";

import {
  importTransactions,
  previewImport,
  type ImportEntryInput,
  type PreviewImportInput,
} from "@/lib/api/imports";
import { failureState } from "@/lib/auth/form-state";
import { requireAccessToken } from "@/lib/auth/session";
import type { ImportPreview } from "@/types/import";
import { getT } from "@/lib/i18n/server";

/** The two steps of bringing a statement in: read it, then keep some of it. */

const ROOT_PATH = "/";

type Refused = { readonly ok: false; readonly error: string };

export type PreviewAnswer =
  | { readonly ok: true; readonly preview: ImportPreview }
  | Refused;

/** Saves nothing, however often it is called. */
export async function previewStatementAction(
  input: PreviewImportInput,
): Promise<PreviewAnswer> {
  const t = await getT();
  const result = await previewImport(await requireAccessToken(), input);
  return result.ok
    ? { ok: true, preview: result.data }
    : { ok: false, error: failureState(t, result.error).error };
}

export type ImportAnswer =
  | { readonly ok: true; readonly imported: number }
  | Refused;

/** All of the rows or none of them, so a refusal never leaves half a month behind. */
export async function importStatementAction(
  walletId: string,
  entries: readonly ImportEntryInput[],
): Promise<ImportAnswer> {
  const t = await getT();
  const result = await importTransactions(
    await requireAccessToken(),
    walletId,
    entries,
  );
  if (!result.ok) {
    return { ok: false, error: failureState(t, result.error).error };
  }

  revalidatePath(ROOT_PATH, "layout");
  return { ok: true, imported: result.data.imported };
}
