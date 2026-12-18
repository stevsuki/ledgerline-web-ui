import { listTransfers, type TransferRecord } from "@/lib/api/transfers";
import { requireAccessToken } from "@/lib/auth/session";
import { clockTimeOf, formatShortDate, isoDayOf } from "@/lib/dates";
import { formatFigure, formatMoney } from "@/lib/format";
import { pagedFromTotal, type Paged } from "@/lib/pagination";
import type { TransferItem } from "@/types/ledger";
import type { Translate } from "@/lib/i18n/translate";
import { getT } from "@/lib/i18n/server";
import { errorText } from "@/lib/auth/form-state";

/** Money moved between the account's own wallets, newest first. */

export const TRANSFER_PAGE_SIZES = [5, 10, 25] as const;

function toItem(t: Translate, record: TransferRecord): TransferItem {
  const day = isoDayOf(record.occurredAt);
  const crossesCurrencies = record.currencyOut !== record.currencyIn;

  return {
    id: record.id,
    route: `${record.fromWalletName} → ${record.toWalletName}`,
    meta: [formatShortDate(t, day), record.note].filter(Boolean).join(" · "),
    amount: formatMoney(record.amountOut, record.currencyOut),
    received: crossesCurrencies
      ? t("{amountIn} arrived", { amountIn: formatMoney(record.amountIn, record.currencyIn) })
      : "",
    draft: {
      id: record.id,
      fromWalletId: record.fromWalletId,
      toWalletId: record.toWalletId,
      amountOut: formatFigure(record.amountOut, record.currencyOut),
      amountIn: crossesCurrencies
        ? formatFigure(record.amountIn, record.currencyIn)
        : "",
      note: record.note,
      date: day,
      time: clockTimeOf(record.occurredAt),
      occurredAt: record.occurredAt,
    },
  };
}

export type TransferScreen = {
  readonly page: Paged<TransferItem>;
  readonly error: string;
};

export async function getTransfers(
  page: number,
  size: number,
): Promise<TransferScreen> {
  const t = await getT();
  const result = await listTransfers(await requireAccessToken(), {
    page,
    perPage: size,
  });
  if (!result.ok) {
    return {
      page: pagedFromTotal<TransferItem>([], page, size, 0),
      error: errorText(t, result.error),
    };
  }
  return {
    page: pagedFromTotal(
      result.data.map((item) => toItem(t, item)),
      page,
      size,
      result.meta?.totalItems ?? 0,
    ),
    error: "",
  };
}
