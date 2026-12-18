import { canReadMenu } from "@/lib/access/menus";
import { toFileResponse } from "@/lib/api/file-response";
import {
  EXPORT_FORMATS,
  streamTransactionExport,
} from "@/lib/api/transactions";
import { getProfile, readAccessToken } from "@/lib/auth/session";
import {
  getTransactionFilterOptions,
  ledgerQuery,
  readLedgerFilters,
} from "@/lib/data/transactions";
import { readOption, type RawSearchParams } from "@/lib/search-params";
import { getT } from "@/lib/i18n/server";

/** The ledger as a file, under the same filters the screen reads. */

const TRANSACTIONS_MENU = "transactions";

export async function GET(request: Request): Promise<Response> {
  const t = await getT();
  const [profile, accessToken] = await Promise.all([
    getProfile(),
    readAccessToken(),
  ]);

  if (!profile || !accessToken || !canReadMenu(profile.menus, TRANSACTIONS_MENU)) {
    // No redirect: a download is not a navigation.
    return new Response("Not authorised", { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const params: RawSearchParams = Object.fromEntries(searchParams);
  const filters = readLedgerFilters(params, await getTransactionFilterOptions());
  const format = readOption(params, "format", EXPORT_FORMATS);

  const upstream = await streamTransactionExport(
    accessToken,
    ledgerQuery(filters),
    format,
  );
  return toFileResponse(upstream, {
    service: "transactions",
    contentType: "application/octet-stream",
    filename: t("transactions.{format}", { format }),
  });
}
