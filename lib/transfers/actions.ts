"use server";

import { revalidatePath } from "next/cache";

import { deleteTransfer, saveTransfer } from "@/lib/api/transfers";
import {
  failureState,
  localFailureState,
  noticeState,
  type AuthFormState,
} from "@/lib/auth/form-state";
import { requireAccessToken } from "@/lib/auth/session";
import { stampOf } from "@/lib/dates";
import { parseFigure } from "@/lib/format";
import { TRANSFER_FIELD } from "@/lib/transfer-fields";
import { parseCurrency } from "@/lib/wallet-fields";
import { getT } from "@/lib/i18n/server";

/** Money moved between two of the account's own wallets. */

/** Both balances move, and every screen that states one reads them. */
const ROOT_PATH = "/";

const CHECK_FIELDS = "Check the highlighted fields and try again.";
const AMOUNT_ERROR = "Enter the amount as a number above zero.";
const DATE_ERROR = "Pick the date this happened.";

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/** A figure above zero in the currency it was typed in, or `null`. */
function amountOf(
  formData: FormData,
  field: string,
  currencyField: string,
): number | null {
  const currency = parseCurrency(text(formData, currencyField));
  const amount = parseFigure(text(formData, field), currency);
  return amount !== null && amount > 0 ? amount : null;
}

export async function saveTransferAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const t = await getT();
  const id = text(formData, TRANSFER_FIELD.id);
  const date = text(formData, TRANSFER_FIELD.date);
  const crossesCurrencies =
    text(formData, TRANSFER_FIELD.currencyOut) !==
    text(formData, TRANSFER_FIELD.currencyIn);

  const amountOut = amountOf(
    formData,
    TRANSFER_FIELD.amountOut,
    TRANSFER_FIELD.currencyOut,
  );
  const amountIn = crossesCurrencies
    ? amountOf(formData, TRANSFER_FIELD.amountIn, TRANSFER_FIELD.currencyIn)
    : null;

  const fieldErrors: Record<string, string> = {};
  if (amountOut === null) {
    fieldErrors[TRANSFER_FIELD.amountOut] = t(AMOUNT_ERROR);
  }
  if (crossesCurrencies && amountIn === null) {
    fieldErrors[TRANSFER_FIELD.amountIn] = t(AMOUNT_ERROR);
  }
  if (date === "") {
    fieldErrors[TRANSFER_FIELD.date] = t(DATE_ERROR);
  }
  if (amountOut === null || Object.keys(fieldErrors).length > 0) {
    return localFailureState(t(CHECK_FIELDS), fieldErrors);
  }

  const result = await saveTransfer(await requireAccessToken(), id, {
    fromWalletId: text(formData, TRANSFER_FIELD.from),
    toWalletId: text(formData, TRANSFER_FIELD.to),
    amountOut,
    amountIn,
    note: text(formData, TRANSFER_FIELD.note),
    occurredAt: stampOf(
      date,
      text(formData, TRANSFER_FIELD.time),
      text(formData, TRANSFER_FIELD.exact),
    ),
  });
  if (!result.ok) {
    return failureState(t, result.error);
  }

  revalidatePath(ROOT_PATH, "layout");
  return noticeState(id ? t("Transfer updated") : t("Transfer saved"));
}

/** "" means it went through, as `deleteTransactionAction` answers. */
export async function deleteTransferAction(transferId: string): Promise<string> {
  const t = await getT();
  if (!transferId) {
    return "";
  }

  const result = await deleteTransfer(await requireAccessToken(), transferId);
  if (!result.ok) {
    return failureState(t, result.error).error;
  }

  revalidatePath(ROOT_PATH, "layout");
  return "";
}
