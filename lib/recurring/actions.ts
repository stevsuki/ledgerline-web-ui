"use server";

import { revalidatePath } from "next/cache";

import {
  confirmRecurring,
  createRecurring,
  deleteRecurring,
  updateRecurring,
} from "@/lib/api/recurring";
import {
  failureState,
  localFailureState,
  noticeState,
  type AuthFormState,
} from "@/lib/auth/form-state";
import { requireAccessToken } from "@/lib/auth/session";
import { parseIsoDate } from "@/lib/dates";
import { parseFigure } from "@/lib/format";
import {
  RECURRING_FIELD,
  parseFrequency,
  parseRecordMode,
} from "@/lib/recurring-fields";
import { parseCurrency } from "@/lib/wallet-fields";
import { getT } from "@/lib/i18n/server";

/** The recurring screen's mutations, over the live `/recurring` endpoints. */

const RECURRING_PATH = "/recurring";
/** A recorded payment is a transaction, so everything that reads one goes stale. */
const PAYMENT_PATHS = ["/transactions", "/dashboard", "/wallets", "/budgets"];

const JAKARTA_OFFSET = "+07:00";
const PAYMENT_TIME = "00:00";

const CHECK_FIELDS = "Check the highlighted fields and try again.";
const NAME_ERROR = "Give this item a name.";
const AMOUNT_ERROR = "Enter the amount as a number above zero.";
const DUE_ERROR = "Pick the date this is next due.";
const PAID_ON_ERROR = "Pick the date this was paid.";

/** Saving an automatic item that is due today records its payment too. */
function refreshLedger(): void {
  revalidatePath(RECURRING_PATH);
  for (const path of PAYMENT_PATHS) {
    revalidatePath(path);
  }
  revalidatePath("/", "layout");
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function readAmount(formData: FormData): number | null {
  const currency = parseCurrency(text(formData, RECURRING_FIELD.currency));
  const amount = parseFigure(text(formData, RECURRING_FIELD.amount), currency);
  return amount !== null && amount > 0 ? amount : null;
}

export async function saveRecurringAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const t = await getT();
  const id = text(formData, RECURRING_FIELD.id);
  const name = text(formData, RECURRING_FIELD.name);
  const nextDueDate = text(formData, RECURRING_FIELD.nextDueDate);
  const values = {
    [RECURRING_FIELD.id]: id,
    [RECURRING_FIELD.name]: name,
    [RECURRING_FIELD.amount]: text(formData, RECURRING_FIELD.amount),
  };

  const amount = readAmount(formData);
  const fieldErrors: Record<string, string> = {};
  if (name === "") {
    fieldErrors[RECURRING_FIELD.name] = t(NAME_ERROR);
  }
  if (amount === null) {
    fieldErrors[RECURRING_FIELD.amount] = t(AMOUNT_ERROR);
  }
  if (!parseIsoDate(nextDueDate)) {
    fieldErrors[RECURRING_FIELD.nextDueDate] = t(DUE_ERROR);
  }
  if (amount === null || Object.keys(fieldErrors).length > 0) {
    return localFailureState(t(CHECK_FIELDS), fieldErrors, values);
  }

  const input = {
    categoryId: text(formData, RECURRING_FIELD.category),
    walletId: text(formData, RECURRING_FIELD.wallet),
    name,
    amount,
    frequency: parseFrequency(text(formData, RECURRING_FIELD.frequency)),
    nextDueDate,
    isPaused: formData.get(RECURRING_FIELD.isPaused) !== null,
    isAutomatic:
      parseRecordMode(text(formData, RECURRING_FIELD.recordMode)) === "auto",
  };

  const accessToken = await requireAccessToken();
  const result = id
    ? await updateRecurring(accessToken, id, input)
    : await createRecurring(accessToken, input);
  if (!result.ok) {
    return failureState(t, result.error, values);
  }

  refreshLedger();
  return noticeState(
    id
      ? t("{name} updated.", { name: result.data.name })
      : t("{name} scheduled.", { name: result.data.name }),
  );
}

/** "" means it went through. */
export async function deleteRecurringAction(id: string): Promise<string> {
  const t = await getT();
  if (!id) {
    return "";
  }

  const accessToken = await requireAccessToken();
  const result = await deleteRecurring(accessToken, id);
  if (!result.ok) {
    return failureState(t, result.error).error;
  }

  revalidatePath(RECURRING_PATH);
  return "";
}

/** Records this cycle's payment as a transaction and moves the due date on. */
export async function confirmRecurringAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const t = await getT();
  const id = text(formData, RECURRING_FIELD.id);
  const paidOn = text(formData, RECURRING_FIELD.paidOn);
  const values = {
    [RECURRING_FIELD.id]: id,
    [RECURRING_FIELD.amount]: text(formData, RECURRING_FIELD.amount),
  };

  const amount = readAmount(formData);
  const fieldErrors: Record<string, string> = {};
  if (amount === null) {
    fieldErrors[RECURRING_FIELD.amount] = t(AMOUNT_ERROR);
  }
  if (!parseIsoDate(paidOn)) {
    fieldErrors[RECURRING_FIELD.paidOn] = t(PAID_ON_ERROR);
  }
  if (amount === null || Object.keys(fieldErrors).length > 0) {
    return localFailureState(t(CHECK_FIELDS), fieldErrors, values);
  }

  const accessToken = await requireAccessToken();
  const result = await confirmRecurring(accessToken, id, {
    amount,
    occurredAt: `${paidOn}T${PAYMENT_TIME}:00${JAKARTA_OFFSET}`,
    note: text(formData, RECURRING_FIELD.note),
  });
  if (!result.ok) {
    return failureState(t, result.error, values);
  }

  refreshLedger();
  return noticeState(t("{name} recorded.", { name: result.data.name }));
}
