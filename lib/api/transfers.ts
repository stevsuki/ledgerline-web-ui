import {
  apiRequest,
  withQuery,
  withoutData,
} from "@/lib/api/client";
import { isRecord, readEnum, readNumber, readString } from "@/lib/api/parse";
import { CURRENCY_ORDER } from "@/lib/wallet-fields";
import type { ApiResult } from "@/types/api";
import type { CurrencyCode } from "@/types/ledger";

/**
 * The `/transfers` endpoints: money moved between two of the account's own
 * wallets. It is neither income nor expense, so no report counts it — only the
 * two balances do. Each side keeps its own amount, since the rate on a
 * cross-currency transfer is a fact about that transfer, not one to look up.
 */

const TRANSFERS = "/transfers";

export type TransferRecord = {
  readonly id: string;
  readonly fromWalletId: string;
  readonly toWalletId: string;
  readonly fromWalletName: string;
  readonly toWalletName: string;
  readonly amountOut: number;
  readonly currencyOut: CurrencyCode;
  readonly amountIn: number;
  readonly currencyIn: CurrencyCode;
  readonly note: string;
  readonly occurredAt: string;
};

function parseTransfer(raw: unknown): TransferRecord | null {
  if (!isRecord(raw)) {
    return null;
  }

  const id = readString(raw, "id");
  if (!id) {
    return null;
  }

  return {
    id,
    fromWalletId: readString(raw, "from_wallet_id") ?? "",
    toWalletId: readString(raw, "to_wallet_id") ?? "",
    fromWalletName: readString(raw, "from_wallet_name") ?? "",
    toWalletName: readString(raw, "to_wallet_name") ?? "",
    amountOut: readNumber(raw, "amount_out") ?? 0,
    currencyOut: readEnum(raw, "currency_out", CURRENCY_ORDER, "IDR"),
    amountIn: readNumber(raw, "amount_in") ?? 0,
    currencyIn: readEnum(raw, "currency_in", CURRENCY_ORDER, "IDR"),
    note: readString(raw, "note") ?? "",
    occurredAt: readString(raw, "occurred_at") ?? "",
  };
}

function parseTransfers(raw: unknown): readonly TransferRecord[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .map(parseTransfer)
    .filter((entry): entry is TransferRecord => entry !== null);
}

export type TransferListQuery = {
  readonly page: number;
  readonly perPage: number;
};

/** GET /transfers — newest first, paged. */
export async function listTransfers(
  accessToken: string,
  query: TransferListQuery,
): Promise<ApiResult<readonly TransferRecord[]>> {
  const result = await apiRequest({
    path: withQuery(TRANSFERS, { page: query.page, per_page: query.perPage }),
    method: "GET",
    accessToken,
  });
  return result.ok ? { ...result, data: parseTransfers(result.data) } : result;
}

export type TransferInput = {
  readonly fromWalletId: string;
  readonly toWalletId: string;
  readonly amountOut: number;
  /** Only between two currencies; within one, what leaves is what arrives. */
  readonly amountIn: number | null;
  readonly note: string;
  /** RFC3339. */
  readonly occurredAt: string;
};

/** POST /transfers, or PATCH /transfers/{id} — both take the whole record. */
export async function saveTransfer(
  accessToken: string,
  id: string,
  input: TransferInput,
): Promise<ApiResult<null>> {
  return withoutData(
    await apiRequest({
      path: id ? `${TRANSFERS}/${id}` : TRANSFERS,
      method: id ? "PATCH" : "POST",
      accessToken,
      body: {
        from_wallet_id: input.fromWalletId,
        to_wallet_id: input.toWalletId,
        amount_out: input.amountOut,
        ...(input.amountIn === null ? {} : { amount_in: input.amountIn }),
        note: input.note,
        occurred_at: input.occurredAt,
      },
    }),
  );
}

/** DELETE /transfers/{id} */
export async function deleteTransfer(
  accessToken: string,
  id: string,
): Promise<ApiResult<null>> {
  return withoutData(
    await apiRequest({
      path: `${TRANSFERS}/${id}`,
      method: "DELETE",
      accessToken,
    }),
  );
}
