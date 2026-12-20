import type { Translate } from "@/lib/i18n/translate";

/** Two date formats meet in this app and neither converts for free. */

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const DAYS_PER_WEEK = 7;

/** Six rows always, so the popover never changes height between months. */
const WEEKS_SHOWN = 6;

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

/** Sunday-first, matching the artboard's week strips. */
export const WEEKDAYS = [
  { key: "sun", label: "Sunday" },
  { key: "mon", label: "Monday" },
  { key: "tue", label: "Tuesday" },
  { key: "wed", label: "Wednesday" },
  { key: "thu", label: "Thursday" },
  { key: "fri", label: "Friday" },
  { key: "sat", label: "Saturday" },
] as const;

export type DateRange = { readonly from: string; readonly to: string };

export const EMPTY_RANGE: DateRange = { from: "", to: "" };

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * The workspace keeps Jakarta time, so "today" and the day a timestamp fell on
 * are both read there — not in whatever zone the server happens to run in.
 */
const JAKARTA_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today in Jakarta, as an ISO day. Live screens date their figures against it. */
export function todayInJakarta(): string {
  return JAKARTA_DAY.format(new Date());
}

/** The Jakarta calendar day an API timestamp fell on; "" when it is unreadable. */
/** Whether a day falls in the month the ledger opens on. */
export function isThisMonth(isoDay: string): boolean {
  return isoDay.slice(0, 7) === todayInJakarta().slice(0, 7);
}

export function isoDayOf(timestamp: string): string {
  const parsed = new Date(timestamp);
  return Number.isNaN(parsed.getTime()) ? "" : JAKARTA_DAY.format(parsed);
}

const JAKARTA_CLOCK = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jakarta",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/**
 * The Jakarta clock time a stamp fell at, as a `<input type="time">` reads it.
 * The day is not enough to edit an entry with: saving it back without the time
 * would quietly move every entry to midnight.
 */
export function clockTimeOf(timestamp: string): string {
  const parsed = new Date(timestamp);
  return Number.isNaN(parsed.getTime()) ? "" : JAKARTA_CLOCK.format(parsed);
}

/** The workspace keeps Jakarta time, so a typed day and time are stamped in its zone. */
export const JAKARTA_OFFSET = "+07:00";
const DEFAULT_TIME = "00:00";

/**
 * A typed day and time as one RFC3339 stamp.
 *
 * A time field has no seconds, and a wallet's balance counts only what came
 * after the moment it was stated — so an entry recorded in the same minute as
 * the wallet would land just before it and never move the figure. `exact` is the
 * moment the form opened on, or the one the entry already had; while the typed
 * minute is still that one, its seconds are kept.
 */
export function stampOf(day: string, time: string, exact = ""): string {
  if (exact !== "" && isoDayOf(exact) === day && clockTimeOf(exact) === time) {
    return new Date(exact).toISOString();
  }
  return `${day}T${time || DEFAULT_TIME}:00${JAKARTA_OFFSET}`;
}

export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** `null` for anything that is not a real calendar day, `2026-02-30` included. */
export function parseIsoDate(value: string): Date | null {
  if (!ISO_DATE_PATTERN.test(value)) {
    return null;
  }

  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  const date = new Date(year, month - 1, day);

  const isReal = date.getMonth() === month - 1 && date.getDate() === day;
  return isReal ? date : null;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function shiftMonth(date: Date, months: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + months, 1);
}

export function monthLabel(t: Translate, date: Date): string {
  return `${t(MONTH_NAMES[date.getMonth()])} ${date.getFullYear()}`;
}

/** Each language shortens its own month names, so the short form is a phrase of its own. */
const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** "Sep" — a month where its year is said elsewhere. */
export function monthShort(t: Translate, date: Date): string {
  return t(MONTH_SHORT[date.getMonth()]);
}

/** The 42 days a month grid shows: the month, padded out of its neighbours. */
export function monthGrid(month: Date): readonly Date[] {
  const first = startOfMonth(month);
  const start = addDays(first, -first.getDay());

  return Array.from({ length: WEEKS_SHOWN * DAYS_PER_WEEK }, (_, offset) =>
    addDays(start, offset),
  );
}

/** ISO days are lexicographically ordered, so a range test is a string test. */
export function isWithin(iso: string, range: DateRange): boolean {
  if (range.from && iso < range.from) {
    return false;
  }
  return !(range.to && iso > range.to);
}

export function clampIso(iso: string, min: string, max: string): string {
  if (iso < min) {
    return min;
  }
  return iso > max ? max : iso;
}

/** A range is only ever stored low-to-high, whichever end was clicked first. */
export function orderRange(a: string, b: string): DateRange {
  return a <= b ? { from: a, to: b } : { from: b, to: a };
}

function dayAndMonth(t: Translate, date: Date): string {
  return `${date.getDate()} ${monthShort(t, date)}`;
}

/**
 * "Thursday, 27 August" — the day heading a ledger group prints. Derived from
 * the row's own ISO date rather than typed beside it, so a weekday can never
 * disagree with the date it labels.
 */
export function formatDayHeading(t: Translate, iso: string): string {
  const date = parseIsoDate(iso);
  if (!date) {
    return iso;
  }
  return `${t(WEEKDAYS[date.getDay()].label)}, ${date.getDate()} ${t(MONTH_NAMES[date.getMonth()])}`;
}

function shortDay(t: Translate, iso: string): string {
  const date = parseIsoDate(iso);
  if (!date) {
    return iso;
  }
  return `${dayAndMonth(t, date)} ${date.getFullYear()}`;
}

/** "17 Dec 2026" — what a date field prints for the day it holds. */
export function formatShortDate(t: Translate, iso: string): string {
  return shortDay(t, iso);
}

const MS_PER_DAY = 86_400_000;

/** Past this, "N days ago" stops being easier to read than the date itself. */
const RELATIVE_DAY_LIMIT = 30;

/** "18 Sep" — the short day a wallet card prints. */
export function formatDayMonth(t: Translate, iso: string): string {
  const date = parseIsoDate(iso);
  return date ? dayAndMonth(t, date) : iso;
}

/** Whole days from one ISO day to another; negative when `to` is the earlier. */
export function daysBetween(fromIso: string, toIso: string): number {
  const from = parseIsoDate(fromIso);
  const to = parseIsoDate(toIso);
  if (!from || !to) {
    return 0;
  }
  return Math.round((to.getTime() - from.getTime()) / MS_PER_DAY);
}

/**
 * "today" / "yesterday" / "6 days ago" / "on 18 Jul". Nothing in the app syncs,
 * so how stale a figure is has to be stated rather than implied.
 */
export function formatSince(t: Translate, iso: string, todayIso: string): string {
  const then = parseIsoDate(iso);
  const today = parseIsoDate(todayIso);
  if (!then || !today) {
    return "—";
  }

  const days = Math.round((today.getTime() - then.getTime()) / MS_PER_DAY);
  if (days <= 0) {
    return t("today");
  }
  if (days === 1) {
    return t("yesterday");
  }
  return days < RELATIVE_DAY_LIMIT ? t("{days} days ago", { days }) : t("on {iso}", { iso: formatDayMonth(t, iso) });
}

/**
 * The next time a statement day comes round — this month if it is still ahead,
 * otherwise the next one. A 31st is pulled back to the length of the month.
 */
export function nextDueDate(dueDay: number, todayIso: string): string {
  const today = parseIsoDate(todayIso);
  if (!today) {
    return "";
  }

  const monthOffset = today.getDate() <= dueDay ? 0 : 1;
  const month = new Date(today.getFullYear(), today.getMonth() + monthOffset, 1);
  const lastDay = new Date(
    month.getFullYear(),
    month.getMonth() + 1,
    0,
  ).getDate();

  return toIsoDate(
    new Date(month.getFullYear(), month.getMonth(), Math.min(dueDay, lastDay)),
  );
}

/** What the trigger button and the export summary print. */
export function formatRangeLabel(t: Translate, range: DateRange, fallback: string): string {
  if (!range.from && !range.to) {
    return fallback;
  }
  if (range.from && !range.to) {
    return t("From {from}", { from: shortDay(t, range.from) });
  }
  if (!range.from && range.to) {
    return t("Until {to}", { to: shortDay(t, range.to) });
  }
  if (range.from === range.to) {
    return shortDay(t, range.from);
  }

  const sameMonth = range.from.slice(0, 7) === range.to.slice(0, 7);
  const start = sameMonth
    ? String(parseIsoDate(range.from)?.getDate() ?? "")
    : shortDay(t, range.from);

  return `${start} – ${shortDay(t, range.to)}`;
}

/** The preset names, so a chip can call a range what the segments call it. */
const PRESET_LABEL: Readonly<Record<RangePresetId, string>> = {
  "7d": "7 days",
  "30d": "30 days",
  month: "This month",
  all: "",
};

/** The shortest label that is still true, for the filter bar's chip. */
export function formatRangeChip(t: Translate, 
  range: DateRange,
  todayIso: string,
  fallback: string,
): string {
  const preset = matchingPreset(range, todayIso);
  if (preset === "all") {
    return fallback;
  }
  if (preset) {
    return t(PRESET_LABEL[preset]);
  }

  const start = parseIsoDate(range.from);
  const end = parseIsoDate(range.to);
  const year = todayIso.slice(0, 4);
  const isThisYear =
    range.from.slice(0, 4) === year && range.to.slice(0, 4) === year;

  if (!start || !end || !isThisYear) {
    return formatRangeLabel(t, range, fallback);
  }

  if (range.from === range.to) {
    return dayAndMonth(t, start);
  }

  const sameMonth = range.from.slice(0, 7) === range.to.slice(0, 7);
  const from = sameMonth ? String(start.getDate()) : dayAndMonth(t, start);
  return `${from} – ${dayAndMonth(t, end)}`;
}

/* presets — The four shortcuts that answer most range questions on their own. */

export const RANGE_PRESET_IDS = ["7d", "30d", "month", "all"] as const;

export type RangePresetId = (typeof RANGE_PRESET_IDS)[number];

export const RANGE_PRESETS: readonly {
  readonly id: RangePresetId;
  readonly label: string;
}[] = [
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "month", label: "This month" },
  { id: "all", label: "All" },
];

const PRESET_LOOKBACK_DAYS: Readonly<Record<"7d" | "30d", number>> = {
  "7d": 6,
  "30d": 29,
};

export function presetRange(id: RangePresetId, todayIso: string): DateRange {
  const today = parseIsoDate(todayIso);
  if (!today || id === "all") {
    return EMPTY_RANGE;
  }

  if (id === "month") {
    return { from: toIsoDate(startOfMonth(today)), to: todayIso };
  }

  return { from: toIsoDate(addDays(today, -PRESET_LOOKBACK_DAYS[id])), to: todayIso };
}

/** Which shortcut, if any, the current range is already showing. */
export function matchingPreset(
  range: DateRange,
  todayIso: string,
): RangePresetId | null {
  const match = RANGE_PRESET_IDS.find((id) => {
    const preset = presetRange(id, todayIso);
    return preset.from === range.from && preset.to === range.to;
  });
  return match ?? null;
}
