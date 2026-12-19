"use server";

import { revalidatePath } from "next/cache";

import {
  addDebtPayment,
  createDebt,
  deleteDebt,
  deleteDebtPayment,
  listDebtPayments,
  updateDebt,
} from "@/lib/api/debts";
import {
  failureState,
  localFailureState,
  noticeState,
  type AuthFormState,
} from "@/lib/auth/form-state";
import { requireAccessToken } from "@/lib/auth/session";
import {
  clockTimeOf,
  formatDayMonth,
  isoDayOf,
  parseIsoDate,
  stampOf,
  todayInJakarta,
} from "@/lib/dates";
import { DEBT_FIELD, parseDebtDirection } from "@/lib/debt-fields";
import { formatMoney, parseFigure } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import { parseCurrency } from "@/lib/wallet-fields";
import type { CurrencyCode } from "@/types/ledger";

/** The debts screen's mutations, over the live `/debts` endpoints. */

/**
 * A debt moves a wallet and counts in net worth, and the dated ones raise
 * reminders, so every screen that reads one of those goes stale with it.
 */
const DEBT_PATHS = ["/debts", "/wallets", "/dashboard", "/reminders"];

const CHECK_FIELDS = "Check the highlighted fields and try again.";
const NAME_ERROR = "Say who the money is owed to or by.";
const AMOUNT_ERROR = "Enter the amount as a number above zero.";
const DATE_ERROR = "Pick a date.";
const FUTURE_ERROR = "Pick a day that is not in the future.";

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function revalidateDebts(): void {
  for (const path of DEBT_PATHS) {
    revalidatePath(path);
  }
}

function readPositive(formData: FormData, key: string, currency: CurrencyCode): number | null {
  const amount = parseFigure(text(formData, key), currency);
  return amount !== null && amount > 0 ? amount : null;
}

/**
 * A typed day as the moment it happened. Today is now, so it lands after any
 * balance stated earlier today and moves the wallet; an earlier day keeps the
 * time it already had, or noon. A day before the wallet's balance was stated
 * is already inside that balance, and the backend leaves the wallet alone.
 */
function momentOf(day: string, today: string, existing: string): string {
  if (existing !== "" && isoDayOf(existing) === day) {
    return stampOf(day, clockTimeOf(existing), existing);
  }
  if (day === today) {
    return new Date().toISOString();
  }
  return stampOf(day, "12:00");
}

export async function saveDebtAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const t = await getT();
  const id = text(formData, DEBT_FIELD.id);
  const counterparty = text(formData, DEBT_FIELD.counterparty);
  const occurredOn = text(formData, DEBT_FIELD.occurredOn);
  const dueDate = text(formData, DEBT_FIELD.dueDate);
  const currency = parseCurrency(text(formData, DEBT_FIELD.currency));
  const today = todayInJakarta();
  const values = {
    [DEBT_FIELD.id]: id,
    [DEBT_FIELD.counterparty]: counterparty,
    [DEBT_FIELD.amount]: text(formData, DEBT_FIELD.amount),
  };

  const amount = readPositive(formData, DEBT_FIELD.amount, currency);
  const fieldErrors: Record<string, string> = {};
  if (counterparty === "") {
    fieldErrors[DEBT_FIELD.counterparty] = t(NAME_ERROR);
  }
  if (amount === null) {
    fieldErrors[DEBT_FIELD.amount] = t(AMOUNT_ERROR);
  }
  if (!parseIsoDate(occurredOn)) {
    fieldErrors[DEBT_FIELD.occurredOn] = t(DATE_ERROR);
  } else if (occurredOn > today) {
    fieldErrors[DEBT_FIELD.occurredOn] = t(FUTURE_ERROR);
  }
  if (dueDate !== "" && !parseIsoDate(dueDate)) {
    fieldErrors[DEBT_FIELD.dueDate] = t(DATE_ERROR);
  }
  if (amount === null || Object.keys(fieldErrors).length > 0) {
    return localFailureState(t(CHECK_FIELDS), fieldErrors, values);
  }

  const input = {
    counterparty,
    walletId: text(formData, DEBT_FIELD.wallet),
    amount,
    occurredAt: momentOf(occurredOn, today, text(formData, "occurred_at")),
    dueDate,
    note: text(formData, DEBT_FIELD.note),
  };

  const accessToken = await requireAccessToken();
  const result = id
    ? await updateDebt(accessToken, today, id, input)
    : await createDebt(accessToken, today, {
        ...input,
        direction: parseDebtDirection(text(formData, DEBT_FIELD.direction)),
      });
  if (!result.ok) {
    return failureState(t, result.error, values);
  }

  revalidateDebts();
  const name = result.data.counterparty;
  if (id) {
    return noticeState(t("Debt with {name} updated.", { name }));
  }
  return noticeState(
    result.data.direction === "payable"
      ? t("Recorded {amount} borrowed from {name}.", { amount: formatMoney(amount, currency), name })
      : t("Recorded {amount} lent to {name}.", { amount: formatMoney(amount, currency), name }),
  );
}

/** "" means it went through. */
export async function deleteDebtAction(id: string): Promise<string> {
  const t = await getT();
  if (!id) {
    return "";
  }
  const accessToken = await requireAccessToken();
  const result = await deleteDebt(accessToken, id);
  if (!result.ok) {
    return failureState(t, result.error).error;
  }
  revalidateDebts();
  return "";
}

/** Part or all of what is left, paid out or collected through a wallet. */
export async function addDebtPaymentAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const t = await getT();
  const id = text(formData, DEBT_FIELD.id);
  const paidOn = text(formData, DEBT_FIELD.paidOn);
  const currency = parseCurrency(text(formData, DEBT_FIELD.currency));
  const today = todayInJakarta();
  const values = {
    [DEBT_FIELD.id]: id,
    [DEBT_FIELD.amount]: text(formData, DEBT_FIELD.amount),
  };

  const amount = readPositive(formData, DEBT_FIELD.amount, currency);
  const fieldErrors: Record<string, string> = {};
  if (amount === null) {
    fieldErrors[DEBT_FIELD.amount] = t(AMOUNT_ERROR);
  }
  if (!parseIsoDate(paidOn)) {
    fieldErrors[DEBT_FIELD.paidOn] = t(DATE_ERROR);
  } else if (paidOn > today) {
    fieldErrors[DEBT_FIELD.paidOn] = t(FUTURE_ERROR);
  }
  if (amount === null || Object.keys(fieldErrors).length > 0) {
    return localFailureState(t(CHECK_FIELDS), fieldErrors, values);
  }

  const accessToken = await requireAccessToken();
  const result = await addDebtPayment(accessToken, today, id, {
    amount,
    walletId: text(formData, DEBT_FIELD.wallet),
    paidAt: momentOf(paidOn, today, ""),
    note: text(formData, DEBT_FIELD.note),
  });
  if (!result.ok) {
    // The backend's own field name for the day is paid_at; the sheet's is paid_on.
    const failed = failureState(t, result.error, values);
    const dayError = failed.fieldErrors.paid_at;
    return dayError
      ? { ...failed, fieldErrors: { ...failed.fieldErrors, [DEBT_FIELD.paidOn]: dayError } }
      : failed;
  }

  revalidateDebts();
  const debt = result.data;
  const moved = { amount: formatMoney(amount, currency), name: debt.counterparty };
  if (debt.status === "settled") {
    return noticeState(t("{amount} recorded. The debt with {name} is settled.", moved));
  }
  return noticeState(
    debt.direction === "payable"
      ? t("{amount} paid to {name}.", moved)
      : t("{amount} received from {name}.", moved),
  );
}

export type PaymentLine = {
  readonly id: string;
  readonly amount: string;
  readonly date: string;
  readonly wallet: string;
  readonly note: string;
};

export type PaymentHistory = {
  readonly items: readonly PaymentLine[];
  readonly error: string;
};

/** The edit sheet's history, read when it opens rather than with every card. */
export async function loadDebtPaymentsAction(id: string): Promise<PaymentHistory> {
  const t = await getT();
  const accessToken = await requireAccessToken();
  const result = await listDebtPayments(accessToken, id);
  if (!result.ok) {
    return { items: [], error: failureState(t, result.error).error };
  }
  return {
    items: result.data.map((item) => ({
      id: item.id,
      amount: formatMoney(item.amount, item.currency),
      date: formatDayMonth(t, isoDayOf(item.paidAt)),
      wallet: item.walletName,
      note: item.note,
    })),
    error: "",
  };
}

/** "" means it went through. */
export async function deleteDebtPaymentAction(debtId: string, paymentId: string): Promise<string> {
  const t = await getT();
  const accessToken = await requireAccessToken();
  const result = await deleteDebtPayment(accessToken, todayInJakarta(), debtId, paymentId);
  if (!result.ok) {
    return failureState(t, result.error).error;
  }
  revalidateDebts();
  return "";
}
