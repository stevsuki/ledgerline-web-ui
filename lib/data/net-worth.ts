import { fetchNetWorth, type NetWorthPoint } from "@/lib/api/wallets";
import { requireAccessToken } from "@/lib/auth/session";
import { monthLabel, monthShort, parseIsoDate } from "@/lib/dates";
import {
  MINUS_SIGN,
  formatBalance,
  formatCompactMoney,
  formatSignedMoney,
} from "@/lib/format";
import { roundTicksAcross } from "@/lib/scale";
import type { CurrencyCode, Tone } from "@/types/ledger";
import { getT } from "@/lib/i18n/server";
import { errorText } from "@/lib/auth/form-state";
import type { Translate } from "@/lib/i18n/translate";

/**
 * What the account is worth at each month's end, drawn under the balance summary.
 * The backend walks the figures back from today's balances; this only places them.
 */

export type NetWorthColumn = {
  readonly id: string;
  readonly label: string;
  readonly title: string;
  readonly assets: string;
  readonly debts: string;
  readonly net: string;
  /** How far up the plot the point sits, 0 to 1. */
  readonly share: number;
};

export type NetWorthTick = {
  readonly id: string;
  readonly label: string;
  readonly share: number;
};

export type NetWorthScreen = {
  readonly total: string;
  /** "+ Rp2.400.000 since November"; "" while there is one month to go on. */
  readonly change: string;
  readonly changeTone: Tone;
  readonly note: string;
  readonly columns: readonly NetWorthColumn[];
  readonly ticks: readonly NetWorthTick[];
  /** Where zero runs, so the wash under the line stops there. */
  readonly zeroShare: number;
  readonly error: string;
};

const EMPTY: NetWorthScreen = {
  total: "",
  change: "",
  changeTone: "muted",
  note: "",
  columns: [],
  ticks: [],
  zeroShare: 0,
  error: "",
};

function monthOf(point: NetWorthPoint): Date {
  return parseIsoDate(`${point.month}-01`) ?? new Date();
}

function tickLabel(value: number, currency: CurrencyCode): string {
  const money = formatCompactMoney(value, currency);
  return value < 0 ? `${MINUS_SIGN}${money}` : money;
}

function toneOf(change: number): Tone {
  if (change === 0) {
    return "muted";
  }
  return change > 0 ? "income" : "expense";
}

function noteOf(t: Translate, uncounted: number): string {
  const basis = t("Worked back from today's balances through the entries on record.");
  if (uncounted === 0) {
    return basis;
  }
  return uncounted === 1
    ? t("{basis} One wallet in another currency is not counted.", { basis })
    : t("{basis} {uncounted} wallets in other currencies are not counted.", { basis, uncounted });
}

export async function getNetWorthScreen(): Promise<NetWorthScreen> {
  const t = await getT();
  const result = await fetchNetWorth(await requireAccessToken());
  if (!result.ok) {
    return { ...EMPTY, error: errorText(t, result.error) };
  }

  const { points, currency, uncountedWallets } = result.data;
  const last = points[points.length - 1];
  if (!last) {
    return EMPTY;
  }

  const nets = points.map((point) => point.net);
  const marks = roundTicksAcross(Math.min(...nets), Math.max(...nets));
  const floor = marks[0];
  const span = marks[marks.length - 1] - floor;
  const shareOf = (value: number) => (span === 0 ? 0 : (value - floor) / span);

  const before = points[points.length - 2];
  const change = before ? last.net - before.net : 0;

  return {
    total: formatBalance(last.net, currency),
    change: before
      ? t("{change} since the end of {before}", { change: formatSignedMoney(change, currency), before: monthLabel(t, monthOf(before)) })
      : "",
    changeTone: toneOf(change),
    note: noteOf(t, uncountedWallets),
    columns: points.map((point) => ({
      id: point.month,
      label: monthShort(t, monthOf(point)),
      title: monthLabel(t, monthOf(point)),
      assets: formatBalance(point.assets, currency),
      debts: formatBalance(point.debts, currency),
      net: formatBalance(point.net, currency),
      share: shareOf(point.net),
    })),
    ticks: marks.map((value) => ({
      id: String(value),
      label: tickLabel(value, currency),
      share: shareOf(value),
    })),
    zeroShare: shareOf(0),
    error: "",
  };
}
