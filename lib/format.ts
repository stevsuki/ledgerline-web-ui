import type { CurrencyCode, MoneySum } from "@/types/ledger";

/**
 * Money formatting, ported from the artboard's `F()` helper.
 *
 * Every amount in the app is a whole number of its currency's smallest unit, as
 * the API states it: rupiah for IDR, cents for USD and SGD. Only this file knows
 * where the decimal point goes, on the way out and on the way back in.
 */

const GROUPED = new Intl.NumberFormat("de-DE");

/** U+2212. The artboard uses a true minus, never a hyphen. */
export const MINUS_SIGN = "−";

/** The artboard groups every currency the German way — "$1.480,00". */
const GROUPED_CENTS = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * What an account states its totals in until it chooses otherwise. A live figure
 * never reads this: the API sends `base_currency` beside every total it sums.
 */
export const DEFAULT_CURRENCY: CurrencyCode = "IDR";

const CURRENCY_PREFIX: Readonly<Record<CurrencyCode, string>> = {
  IDR: "Rp",
  USD: "$",
  SGD: "S$",
};

/** Rupiah is quoted whole; the rest carry cents. */
const CURRENCY_HAS_CENTS: Readonly<Record<CurrencyCode, boolean>> = {
  IDR: false,
  USD: true,
  SGD: true,
};

const CENTS_PER_UNIT = 100;

/** The unsigned figure, grouped, with its cents when the currency has them. */
function groupedFigure(value: number, currency: CurrencyCode): string {
  const magnitude = Math.abs(value);
  return CURRENCY_HAS_CENTS[currency]
    ? GROUPED_CENTS.format(magnitude / CENTS_PER_UNIT)
    : GROUPED.format(magnitude);
}

/** "Rp", "$" or "S$" — what a money field prints before the figure. */
export function currencyPrefix(currency: CurrencyCode): string {
  return CURRENCY_PREFIX[currency];
}

export function formatMoney(value: number, currency: CurrencyCode): string {
  return `${CURRENCY_PREFIX[currency]}${groupedFigure(value, currency)}`;
}

/** Indonesian units, because the figures beside it are grouped that way too. */
const COMPACT = new Intl.NumberFormat("id-ID", {
  notation: "compact",
  maximumFractionDigits: 1,
});

/**
 * "Rp2,5 jt" — a figure an axis or a tight caption has room for. Never the only
 * place a figure is stated: it is rounded, and a ledger is not.
 */
export function formatCompactMoney(value: number, currency: CurrencyCode): string {
  const magnitude = Math.abs(value);
  const units = CURRENCY_HAS_CENTS[currency]
    ? magnitude / CENTS_PER_UNIT
    : magnitude;
  return `${CURRENCY_PREFIX[currency]}${COMPACT.format(units)}`;
}

/** "+ Rp6.800.000" / "− $20,00" — the ledger row format, in any currency. */
export function formatSignedMoney(
  value: number,
  currency: CurrencyCode,
): string {
  const sign = value >= 0 ? "+" : MINUS_SIGN;
  return `${sign} ${formatMoney(value, currency)}`;
}

/** What separates two figures that cannot be added to each other. */
const SUM_SEPARATOR = " · ";

/**
 * A set of per-currency totals, printed side by side rather than added up —
 * "+ Rp1.240.000 · + $180,00". An empty set is a dash, because a day with no
 * net at all is not the same statement as one that netted zero.
 */
export function formatSignedSums(sums: readonly MoneySum[]): string {
  if (sums.length === 0) {
    return "—";
  }
  return sums
    .map((sum) => formatSignedMoney(sum.amount, sum.currency))
    .join(SUM_SEPARATOR);
}

/** The same set unsigned, for a label that already says which way it runs. */
export function formatSums(sums: readonly MoneySum[]): string {
  if (sums.length === 0) {
    return formatMoney(0, DEFAULT_CURRENCY);
  }
  return sums
    .map((sum) => formatMoney(sum.amount, sum.currency))
    .join(SUM_SEPARATOR);
}

/**
 * "−Rp3.240.000" — a balance that is owed rather than held. The minus is glued
 * to the figure here, unlike the spaced sign a ledger row prints.
 */
export function formatBalance(value: number, currency: CurrencyCode): string {
  const money = formatMoney(value, currency);
  return value < 0 ? `${MINUS_SIGN}${money}` : money;
}

/**
 * The bare grouped figure a text field edits — no currency symbol, and a plain
 * hyphen rather than the print minus, because the field is typed back into and
 * a keyboard has no U+2212 on it.
 */
export function formatFigure(value: number, currency: CurrencyCode): string {
  const digits = groupedFigure(value, currency);
  return value < 0 ? `-${digits}` : digits;
}

/** "-12.50" — the figure as a spreadsheet reads it, for a file rather than a screen. */
export function plainFigure(value: number, currency: CurrencyCode): string {
  return CURRENCY_HAS_CENTS[currency]
    ? (value / CENTS_PER_UNIT).toFixed(CENT_DIGITS)
    : String(value);
}

export function formatPercent(ratio: number): string {
  return `${Math.round(ratio * 100)}%`;
}

/**
 * "+13.5%" / "−18%" / "0%" — a change, carrying the same true minus a money
 * figure does. Rounded first, so a change that lands on zero prints unsigned
 * rather than claiming a direction it does not have.
 */
export function formatSignedPercent(ratio: number, fractionDigits = 0): string {
  const rounded = Number((ratio * 100).toFixed(fractionDigits));
  if (rounded === 0) {
    return "0%";
  }
  const sign = rounded > 0 ? "+" : MINUS_SIGN;
  return `${sign}${Math.abs(rounded).toFixed(fractionDigits)}%`;
}

/** A rate quoted to one decimal, the way the artboard quotes a savings rate. */
export function formatPrecisePercent(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}

/** A percentage as a whole number, for the field someone types one into. */
export function toWholePercent(ratio: number): number {
  return Math.round(ratio * 100);
}

/** Below this an alert fires almost at once; above it, never usefully. */
export const PERCENT_MIN = 1;
export const PERCENT_MAX = 100;

/** A trailing sign the field prints and a person may well type back. */
const TRAILING_PERCENT = /%$/;

/**
 * A whole percentage typed into a field, as a ratio — the inverse of
 * `formatPercent`. Like `parseFigure` it answers `null` rather than 0, and for
 * the same reason: a threshold read as 0% would alert on every budget the
 * moment it was saved, which is wrong in the noisiest possible way and gives
 * no sign that what was typed could not be read.
 *
 * Anything outside 1–100 is `null` too. Past 100 the alert can only fire after
 * the row already says "Over limit", which is the stronger word for it.
 */
export function parsePercent(text: string): number | null {
  const digits = text.trim().replace(TRAILING_PERCENT, "").trim();
  if (!DIGITS.test(digits)) {
    return null;
  }

  const percent = Number(digits);
  if (percent < PERCENT_MIN || percent > PERCENT_MAX) {
    return null;
  }
  return percent / 100;
}

/** A share of a whole, guarded so an empty month reads 0 rather than NaN. */
export function shareOf(part: number, whole: number): number {
  return whole === 0 ? 0 : part / whole;
}

/** Clamped to 100 so an over-limit budget never overflows its track. */
export function toTrackWidth(ratio: number): string {
  return `${Math.min(100, ratio * 100).toFixed(0)}%`;
}

/** "Rangga Aditama" -> "RA". Used by every avatar in the app. */
export function initialsOf(name: string): string {
  return name
    .split(" ")
    .map((word) => word.charAt(0))
    .slice(0, 2)
    .join("");
}

/** "27-08-2026 19:40" — the stamp the access tables print. */
const TIMESTAMP = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jakarta",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatTimestamp(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return "—";
  }
  // en-GB groups with slashes; the artboard writes the date with dashes.
  return TIMESTAMP.format(parsed).replace(",", "").replaceAll("/", "-");
}

/* ── shaping a figure while it is typed ────────────────────────────────── */

const NON_DIGITS = /\D/g;
const LEADING_ZEROS = /^0+(?=\d)/;
const THOUSANDS = /\B(?=(\d{3})+(?!\d))/g;
const TYPED_MINUS = /^\s*[-−]/;
const CENT_DIGITS = 2;

/** Digits only, for a field that holds a count, a day or a code. */
export function maskDigits(text: string): string {
  return text.replace(NON_DIGITS, "");
}

/**
 * A money figure as it is typed: letters dropped, thousands grouped with dots,
 * and — on a currency quoted with cents — one comma and two decimals kept. It
 * prints exactly what `parseFigure` reads.
 */
export function maskFigure(
  text: string,
  currency: CurrencyCode,
  allowNegative = false,
): string {
  const sign = allowNegative && TYPED_MINUS.test(text) ? "-" : "";
  const hasCents = CURRENCY_HAS_CENTS[currency];
  const comma = hasCents ? text.indexOf(",") : -1;
  const whole = comma === -1 ? text : text.slice(0, comma);

  const units = maskDigits(whole).replace(LEADING_ZEROS, "");
  const grouped = units.replace(THOUSANDS, ".");
  if (comma === -1) {
    return `${sign}${grouped}`;
  }

  const cents = maskDigits(text.slice(comma + 1)).slice(0, CENT_DIGITS);
  return `${sign}${grouped || "0"},${cents}`;
}

/**
 * The same figure in another currency's shape, for a field whose wallet changed
 * under it. Going to a currency without cents drops them rather than reading
 * "12,50" as 1.250.
 */
export function reshapeFigure(text: string, currency: CurrencyCode): string {
  const whole = text.split(",")[0];
  return maskFigure(CURRENCY_HAS_CENTS[currency] ? text : whole, currency);
}

/* ── reading a typed figure back ───────────────────────────────────────── */

/** Anything that is not a digit once the separators have been taken out. */
const DIGITS = /^\d+$/;

/** Both minus signs: the print one the app writes, the keyboard one it accepts. */
const LEADING_SIGN = /^[-−+]/;

/**
 * The inverse of `formatFigure`: what the person typed, as a whole number of
 * the currency's smallest unit. Grouping dots are dropped and — for the currencies
 * quoted with cents — a comma is read as the decimal point, because that is
 * exactly how the field printed the figure it is being typed over.
 *
 * `null` means it could not be read at all, which is a field error rather than
 * a zero: silently saving 0 over a balance would lose money on screen.
 */
export function parseFigure(
  text: string,
  currency: CurrencyCode,
): number | null {
  const trimmed = text.trim();
  if (trimmed === "") {
    return null;
  }

  const isNegative = trimmed.startsWith("-") || trimmed.startsWith(MINUS_SIGN);
  const body = trimmed
    .replace(LEADING_SIGN, "")
    .replaceAll(".", "")
    .replaceAll(" ", "");

  // Only a cents currency has a decimal separator to read; the rest is grouping.
  const parts = CURRENCY_HAS_CENTS[currency]
    ? body.split(",")
    : [body.replaceAll(",", "")];
  if (parts.length > 2) {
    return null;
  }

  const [units, fraction = ""] = parts;
  if (!DIGITS.test(units) || (fraction !== "" && !DIGITS.test(fraction))) {
    return null;
  }
  // A third decimal is not money in any currency here, so it is not guessed at.
  if (fraction.length > CENT_DIGITS) {
    return null;
  }

  // Joined as digits, never multiplied: 19.99 * 100 is not 1999 in a float.
  const value = Number(
    CURRENCY_HAS_CENTS[currency]
      ? `${units}${fraction.padEnd(CENT_DIGITS, "0")}`
      : units,
  );
  if (!Number.isSafeInteger(value)) {
    return null;
  }

  return isNegative && value !== 0 ? -value : value;
}
