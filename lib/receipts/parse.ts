/** Finding the total, the date and the shop in the raw text of a receipt. */

export type ReceiptLine = {
  readonly text: string;
  /** How sure the OCR engine is of it, 0 to 100. */
  readonly confidence: number;
  /** The same for the least certain figure on the line; 0 when it holds none. */
  readonly figureConfidence: number;
};

export type ReceiptReading = {
  readonly merchant: string | null;
  /** Whole rupiah. */
  readonly total: number | null;
  /** `YYYY-MM-DD`. */
  readonly date: string | null;
};

/** Best label first: a grand total beats a plain one wherever both are printed. */
const TOTAL_LABELS: readonly RegExp[] = [
  /\bgrand\s*total\b/i,
  /\btotal\s*(?:bayar|belanja|pembayaran|tagihan|harga|penjualan|transaksi)\b/i,
  /\b(?:total|t[o0]ta[l1i])\b/i,
  /\b(?:jumlah|jml)\b/i,
];

/** Lines that carry a figure, and often the word "total", without being what was paid. */
const NOT_THE_TOTAL =
  /sub\s*-?\s*total|\b(?:tunai|cash|kembali(?:an)?|change|ppn|pb1|pajak|tax|dpp|disc(?:ount)?|diskon|hemat|voucher|poin|point|items?|qty|pcs|liter|volume)\b/i;

const CASH_LABEL = /\b(?:tunai|cash)\b/i;
const CHANGE_LABEL = /\b(?:kembali(?:an)?|change)\b/i;

/** Grouped (`45.500`, `45,500.00`) or bare (`45500`); grouping may have a stray space. */
const FIGURE = /\d{1,3}(?:[.,]\s?\d{3})+(?:[.,]\d{2})?(?!\d)|\d{3,9}(?:[.,]\d{2})?(?!\d)/g;

const MONTHS: Readonly<Record<string, number>> = {
  jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, ags: 8,
  aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12,
};

const CENTURY = 2000;
const OLDEST_YEAR = 2015;
const DAY_MS = 86_400_000;
const MERCHANT_SEARCH_LINES = 6;
const MERCHANT_MAX_LENGTH = 60;
/** A logo read as letters mostly scores under 65, a printed shop name above 90. */
const MERCHANT_MIN_CONFIDENCE = 70;
/** A striped awning or a rule, read as "UUUUUU" or "IIII". */
const REPEATED_LETTER = /(\p{L})\1{2,}/iu;
/** An address, a labelled row or a priced one. */
const NOT_A_MERCHANT = /:|\d[.,]\d{3}\b|\b(?:total|tunai|cash|kembali|qris|produk|jl|jalan|jln|telp|tlp|npwp|no|kota|kab|rt|rw|tanggal|tgl|kasir|struk|receipt)\b/i;

/** Digits an OCR engine reads as letters, put right only where they sit among digits. */
function repairDigits(line: string): string {
  return line.replace(/(?<![a-z]|\d)(rp)?([\doil|][\doil|.,]{2,})(?![a-z])/gi, (whole, prefix, figure) =>
    /\d/.test(figure)
      ? `${prefix ?? ""}${figure.replace(/o/gi, "0").replace(/[il|]/gi, "1")}`
      : whole,
  );
}

function toRupiah(figure: string): number {
  const compact = figure.replace(/\s/g, "");
  // Two digits after the last separator are cents, which no rupiah receipt uses.
  return Number(compact.replace(/[.,]\d{2}$/, "").replace(/[.,]/g, ""));
}

function lastFigure(line: string | undefined): number | null {
  const figures = line?.match(FIGURE) ?? [];
  // A grouped figure is money; a bare one beside it is more likely a year or a till number.
  const figure = figures.findLast((found) => /[.,]/.test(found)) ?? figures.at(-1);
  const value = figure ? toRupiah(figure) : 0;
  return value > 0 ? value : null;
}

/** The figure on the labelled line, or alone on the one under it. */
function figureAt(lines: readonly string[], index: number): number | null {
  const own = lastFigure(lines[index]);
  if (own !== null) {
    return own;
  }
  const next = lines[index + 1];
  return next && !/[a-z]{3,}/i.test(next) ? lastFigure(next) : null;
}

function labelledFigure(lines: readonly string[], label: RegExp): number | null {
  const index = lines.findIndex((line) => label.test(line));
  return index === -1 ? null : figureAt(lines, index);
}

function findTotal(lines: readonly string[]): number | null {
  for (const label of TOTAL_LABELS) {
    for (let index = lines.length - 1; index >= 0; index -= 1) {
      const line = lines[index];
      const value =
        label.test(line) && !NOT_THE_TOTAL.test(line) ? figureAt(lines, index) : null;
      if (value !== null) {
        return value;
      }
    }
  }

  // No readable total: what was handed over less what came back is the same figure.
  const cash = labelledFigure(lines, CASH_LABEL);
  const change = labelledFigure(lines, CHANGE_LABEL);
  return cash !== null && change !== null && cash > change ? cash - change : null;
}

function isoDate(year: number, month: number, day: number, today: Date): string | null {
  const full = year < 100 ? CENTURY + year : year;
  const date = new Date(Date.UTC(full, month - 1, day));
  const isReal = date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  // A day of slack: the clock here may be behind the till's time zone.
  const isPast = date.getTime() <= today.getTime() + DAY_MS;
  return isReal && isPast && full >= OLDEST_YEAR ? date.toISOString().slice(0, 10) : null;
}

function findDate(text: string, today: Date): string | null {
  for (const [, year, month, day] of text.matchAll(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) {
    const found = isoDate(Number(year), Number(month), Number(day), today);
    if (found) return found;
  }
  for (const [, day, month, year] of text.matchAll(
    /(?<![\d.,])(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})(?!\d)/g,
  )) {
    const found = isoDate(Number(year), Number(month), Number(day), today);
    if (found) return found;
  }
  for (const [, day, name, year] of text.matchAll(
    /\b(\d{1,2})[\s-]+([a-z]{3})[a-z]*[\s-]+(20\d{2}|\d{2})\b/gi,
  )) {
    const month = MONTHS[name.toLowerCase()];
    const found = month ? isoDate(Number(year), month, Number(day), today) : null;
    if (found) return found;
  }
  return null;
}

function findMerchant(lines: readonly ReceiptLine[]): string | null {
  // Doubtful lines go first, so a logo does not use up the few that are searched.
  const legible = lines.filter(
    ({ text, confidence }) =>
      confidence >= MERCHANT_MIN_CONFIDENCE && !REPEATED_LETTER.test(text),
  );
  for (const { text } of legible.slice(0, MERCHANT_SEARCH_LINES)) {
    const name = text.replace(/^[^\p{L}\d]+|[^\p{L}\d.)]+$/gu, "").replace(/\s+/g, " ");
    const letters = name.match(/\p{L}/gu)?.length ?? 0;
    if (letters >= 3 && letters * 2 > name.length && !NOT_A_MERCHANT.test(name)) {
      return name.slice(0, MERCHANT_MAX_LENGTH);
    }
  }
  return null;
}

/** Under this the figures are as likely wrong as right, and the photo is worth retaking. */
const LEGIBLE_CONFIDENCE = 70;

/** Whether the receipt as a whole could be read, longer lines counting for more. */
export function isLegible(read: readonly ReceiptLine[]): boolean {
  const characters = read.reduce((sum, { text }) => sum + text.length, 0);
  const score = read.reduce((sum, { text, confidence }) => sum + text.length * confidence, 0);
  return characters > 0 && score / characters >= LEGIBLE_CONFIDENCE;
}

/**
 * Tesseract is known to read "70.000" as "710.000". Over a hundred test totals
 * every wrong one scored under this, and so did a tenth of the right ones.
 */
const SURE_FIGURE_CONFIDENCE = 90;
/** Shops round to the hundred; "94.609" is nearly always a 0 read as a 9. */
const USUAL_STEP = 100;

/** Whether the total is clear enough to pass without asking for a second look. */
export function isTotalSure(read: readonly ReceiptLine[], total: number): boolean {
  return (
    total % USUAL_STEP === 0 &&
    // Any line will do: a total printed twice and read clearly once is clear.
    read.some(
      ({ text, figureConfidence }) =>
        figureConfidence >= SURE_FIGURE_CONFIDENCE && lastFigure(repairDigits(text)) === total,
    )
  );
}

export function parseReceipt(read: readonly ReceiptLine[], today: Date): ReceiptReading {
  const printed = read.filter(({ text }) => text.trim() !== "");
  const lines = printed.map(({ text }) => repairDigits(text.trim()));
  return {
    merchant: findMerchant(printed),
    total: findTotal(lines),
    date: findDate(lines.join("\n"), today),
  };
}
