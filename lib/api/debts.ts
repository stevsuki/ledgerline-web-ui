import { apiRequest, withParsed, withQuery, withoutData } from "@/lib/api/client";
import { isRecord, readEnum, readNumber, readString } from "@/lib/api/parse";
import {
  DEBT_DIRECTIONS,
  DEBT_STATUSES,
  type DebtDirection,
  type DebtStatus,
} from "@/lib/debt-fields";
import { CURRENCY_ORDER } from "@/lib/wallet-fields";
import type { ApiResult } from "@/types/api";
import type { CurrencyCode } from "@/types/ledger";

/**
 * The `/debts` endpoints: money borrowed from or lent to somebody outside the
 * account. The other side is a free-text name, not an account.
 *
 * Like a transfer it is neither income nor expense, so no report counts it; it
 * moves a wallet instead — borrowing and being paid back bring money in,
 * lending and paying back take it out. What is still owed is summed by the
 * backend from the payments and never stored. Status is measured against the
 * `?date=` this client sends.
 */

const DEBTS = "/debts";
const OVERVIEW = `${DEBTS}/overview`;

export type DebtRecord = {
  readonly id: string;
  readonly direction: DebtDirection;
  readonly counterparty: string;
  readonly walletId: string;
  readonly walletName: string;
  readonly currency: CurrencyCode;
  readonly amount: number;
  readonly paid: number;
  readonly outstanding: number;
  /** Floored by the backend, so a debt one short never reads 100. */
  readonly percent: number;
  /** RFC3339. */
  readonly occurredAt: string;
  /** An ISO day, or "" when there is none. */
  readonly dueDate: string;
  /** Days to the due date, negative when past; null with no date. */
  readonly daysLeft: number | null;
  readonly status: DebtStatus;
  readonly note: string;
  readonly paymentCount: number;
};

export type DebtSideRecord = {
  readonly outstanding: number;
  readonly activeCount: number;
  readonly overdueCount: number;
};

export type DebtOverviewRecord = {
  readonly currency: CurrencyCode;
  readonly payable: DebtSideRecord;
  readonly receivable: DebtSideRecord;
  /** Owed to you less what you owe. */
  readonly net: number;
  readonly settledCount: number;
  /** Debts in another currency, which the totals leave out. */
  readonly uncountedDebts: number;
  /** Unpaid debts with a due date, soonest first. */
  readonly upcoming: readonly DebtRecord[];
};

export type DebtPaymentRecord = {
  readonly id: string;
  readonly walletName: string;
  readonly amount: number;
  readonly currency: CurrencyCode;
  readonly paidAt: string;
  readonly note: string;
};

function readCount(raw: Record<string, unknown>, key: string): number {
  return readNumber(raw, key) ?? 0;
}

function parseList<T>(raw: unknown, parse: (entry: unknown) => T | null): readonly T[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const items: T[] = [];
  for (const entry of raw) {
    const item = parse(entry);
    if (item) {
      items.push(item);
    }
  }
  return items;
}

function parseDebt(raw: unknown): DebtRecord | null {
  if (!isRecord(raw)) {
    return null;
  }
  const id = readString(raw, "id");
  if (!id) {
    return null;
  }

  return {
    id,
    direction: readEnum(raw, "direction", DEBT_DIRECTIONS, "payable"),
    counterparty: readString(raw, "counterparty") ?? "",
    walletId: readString(raw, "wallet_id") ?? "",
    walletName: readString(raw, "wallet_name") ?? "",
    currency: readEnum(raw, "currency", CURRENCY_ORDER, "IDR"),
    amount: readCount(raw, "amount"),
    paid: readCount(raw, "paid"),
    outstanding: readCount(raw, "outstanding"),
    percent: readCount(raw, "percent"),
    occurredAt: readString(raw, "occurred_at") ?? "",
    dueDate: readString(raw, "due_date") ?? "",
    daysLeft: readNumber(raw, "days_left") ?? null,
    status: readEnum(raw, "status", DEBT_STATUSES, "open"),
    note: readString(raw, "note") ?? "",
    paymentCount: readCount(raw, "payment_count"),
  };
}

function parseSide(raw: unknown): DebtSideRecord {
  const side = isRecord(raw) ? raw : {};
  return {
    outstanding: readCount(side, "outstanding"),
    activeCount: readCount(side, "active_count"),
    overdueCount: readCount(side, "overdue_count"),
  };
}

function parseOverview(raw: unknown): DebtOverviewRecord | null {
  if (!isRecord(raw)) {
    return null;
  }
  return {
    currency: readEnum(raw, "currency", CURRENCY_ORDER, "IDR"),
    payable: parseSide(raw.payable),
    receivable: parseSide(raw.receivable),
    net: readCount(raw, "net"),
    settledCount: readCount(raw, "settled_count"),
    uncountedDebts: readCount(raw, "uncounted_debts"),
    upcoming: parseList(raw.upcoming, parseDebt),
  };
}

function parsePayment(raw: unknown): DebtPaymentRecord | null {
  if (!isRecord(raw)) {
    return null;
  }
  const id = readString(raw, "id");
  if (!id) {
    return null;
  }
  return {
    id,
    walletName: readString(raw, "wallet_name") ?? "",
    amount: readCount(raw, "amount"),
    currency: readEnum(raw, "currency", CURRENCY_ORDER, "IDR"),
    paidAt: readString(raw, "paid_at") ?? "",
    note: readString(raw, "note") ?? "",
  };
}

/** GET /debts?date= — every debt, unpaid first; it does not page. */
export async function listDebts(
  accessToken: string,
  today: string,
): Promise<ApiResult<readonly DebtRecord[]>> {
  const result = await apiRequest({
    path: withQuery(DEBTS, { date: today }),
    method: "GET",
    accessToken,
  });
  return result.ok ? { ...result, data: parseList(result.data, parseDebt) } : result;
}

/** GET /debts/overview?date= */
export async function fetchDebtOverview(
  accessToken: string,
  today: string,
): Promise<ApiResult<DebtOverviewRecord>> {
  return withParsed(
    await apiRequest({
      path: withQuery(OVERVIEW, { date: today }),
      method: "GET",
      accessToken,
    }),
    parseOverview,
  );
}

/** GET /debts/{id}/payments — newest first. */
export async function listDebtPayments(
  accessToken: string,
  id: string,
): Promise<ApiResult<readonly DebtPaymentRecord[]>> {
  const result = await apiRequest({
    path: `${DEBTS}/${id}/payments`,
    method: "GET",
    accessToken,
  });
  return result.ok ? { ...result, data: parseList(result.data, parsePayment) } : result;
}

export type DebtInput = {
  readonly counterparty: string;
  readonly walletId: string;
  readonly amount: number;
  /** RFC3339. */
  readonly occurredAt: string;
  /** "" for no due date. */
  readonly dueDate: string;
  readonly note: string;
};

/** POST /debts — the wallet moves at once. */
export async function createDebt(
  accessToken: string,
  today: string,
  input: DebtInput & { readonly direction: DebtDirection },
): Promise<ApiResult<DebtRecord>> {
  return withParsed(
    await apiRequest({
      path: withQuery(DEBTS, { date: today }),
      method: "POST",
      accessToken,
      body: {
        direction: input.direction,
        counterparty: input.counterparty,
        wallet_id: input.walletId,
        amount: input.amount,
        occurred_at: input.occurredAt,
        due_date: input.dueDate === "" ? null : input.dueDate,
        note: input.note,
      },
    }),
    parseDebt,
  );
}

/** PATCH /debts/{id} — the direction never changes; a blank due date says so explicitly. */
export async function updateDebt(
  accessToken: string,
  today: string,
  id: string,
  input: DebtInput,
): Promise<ApiResult<DebtRecord>> {
  const due = input.dueDate === "" ? { clear_due_date: true } : { due_date: input.dueDate };

  return withParsed(
    await apiRequest({
      path: withQuery(`${DEBTS}/${id}`, { date: today }),
      method: "PATCH",
      accessToken,
      body: {
        counterparty: input.counterparty,
        wallet_id: input.walletId,
        amount: input.amount,
        occurred_at: input.occurredAt,
        note: input.note,
        ...due,
      },
    }),
    parseDebt,
  );
}

/** DELETE /debts/{id} — its payments go with it, and the wallets move back. */
export async function deleteDebt(
  accessToken: string,
  id: string,
): Promise<ApiResult<null>> {
  return withoutData(
    await apiRequest({ path: `${DEBTS}/${id}`, method: "DELETE", accessToken }),
  );
}

export type DebtPaymentInput = {
  readonly amount: number;
  readonly walletId: string;
  /** RFC3339. */
  readonly paidAt: string;
  readonly note: string;
};

/** POST /debts/{id}/payments — part or all of what is left. */
export async function addDebtPayment(
  accessToken: string,
  today: string,
  id: string,
  input: DebtPaymentInput,
): Promise<ApiResult<DebtRecord>> {
  return withParsed(
    await apiRequest({
      path: withQuery(`${DEBTS}/${id}/payments`, { date: today }),
      method: "POST",
      accessToken,
      body: {
        amount: input.amount,
        wallet_id: input.walletId,
        paid_at: input.paidAt,
        note: input.note,
      },
    }),
    parseDebt,
  );
}

/** DELETE /debts/{id}/payments/{paymentId} */
export async function deleteDebtPayment(
  accessToken: string,
  today: string,
  id: string,
  paymentId: string,
): Promise<ApiResult<DebtRecord>> {
  return withParsed(
    await apiRequest({
      path: withQuery(`${DEBTS}/${id}/payments/${paymentId}`, { date: today }),
      method: "DELETE",
      accessToken,
    }),
    parseDebt,
  );
}
