import {
  fetchGoalOverview,
  listGoals,
  type GoalOverviewRecord,
  type GoalRecord,
  type SavingsMonthRecord,
} from "@/lib/api/goals";
import { fetchWalletOptions } from "@/lib/api/wallets";
import { requireAccessToken } from "@/lib/auth/session";
import { monthLabel, parseIsoDate, todayInJakarta } from "@/lib/dates";
import { formatFigure, formatMoney } from "@/lib/format";
import { DEFAULT_GOAL_ICON, type GoalStatus, type SavingsMonthState } from "@/lib/goal-fields";
import type { IconKey } from "@/lib/icon-choice";
import type { CurrencyCode, MiniStat, Tone } from "@/types/ledger";
import type { Translate } from "@/lib/i18n/translate";
import { getT } from "@/lib/i18n/server";
import { plural } from "@/lib/i18n/plural";
import { errorText } from "@/lib/auth/form-state";

/**
 * The goals screen, served from `ledgerline-backend`.
 *
 * Every figure on a card — saved, the percentage, the pace, the projection and
 * the status — is the backend's, measured against `todayInJakarta()`. This side
 * only phrases them: a goal "2 months behind" here is the same goal the API
 * called `behind` with `months_behind: 2`, never a ratio worked out twice.
 */

export type GoalDraft = {
  /** "" for a goal that does not exist yet. */
  readonly id: string;
  readonly name: string;
  readonly icon: IconKey;
  readonly walletId: string;
  readonly currency: CurrencyCode;
  readonly targetAmount: string;
  /** "" for no date. */
  readonly targetDate: string;
  /** Only a new goal asks what is already put aside. */
  readonly openingAmount: string;
};

export type GoalCard = {
  readonly id: string;
  readonly name: string;
  readonly icon: IconKey;
  readonly wallet: string;
  /** "Target December 2028" / "No target date". */
  readonly deadline: string;
  readonly percent: string;
  readonly percentValue: number;
  readonly saved: string;
  readonly target: string;
  /** "Rp1.000.000 / month", or what is still missing to say one. */
  readonly pace: string;
  /** "Needs Rp1.833.334 / month", or "" when there is no date to need it by. */
  readonly needed: string;
  readonly eta: string;
  readonly etaTone: Tone;
  readonly isAchieved: boolean;
  readonly currency: CurrencyCode;
  /** The raw figure, for the sheet that takes money back out. */
  readonly savedAmount: number;
  readonly draft: GoalDraft;
};

export type WalletChoice = {
  readonly value: string;
  readonly label: string;
  readonly currency: CurrencyCode;
};

export type StreakMonth = {
  readonly id: string;
  readonly label: string;
  readonly title: string;
  readonly state: SavingsMonthState;
};

export type SavingsStreakPanel = {
  readonly headline: string;
  readonly body: string;
  readonly months: readonly StreakMonth[];
};

export type GoalsScreen = {
  readonly cards: readonly GoalCard[];
  readonly stats: readonly MiniStat[];
  readonly subtitle: string;
  readonly streak: SavingsStreakPanel | null;
  readonly wallets: readonly WalletChoice[];
  /** Null when there is no wallet to keep a goal's money in. */
  readonly draft: GoalDraft | null;
  readonly today: string;
  readonly error: string;
};

function monthOf(t: Translate, iso: string): string {
  const date = parseIsoDate(iso);
  return date ? monthLabel(t, date) : iso;
}

const STATUS_TONE: Readonly<Record<GoalStatus, Tone>> = {
  achieved: "income",
  on_track: "income",
  behind: "warn",
  overdue: "expense",
  in_progress: "muted",
  no_pace: "muted",
};

function etaOf(t: Translate, record: GoalRecord): string {
  switch (record.status) {
    case "achieved":
      return t("Target reached");
    case "on_track":
      return record.projectedMonth
        ? t("On track · done by {month}", {
            month: monthOf(t, record.projectedMonth),
          })
        : t("On track");
    case "behind":
      return t("{months} behind", {
        months: plural(t, record.monthsBehind, "month"),
      });
    case "overdue":
      return t("Past its target date");
    case "in_progress":
      return t("Done by {month}", {
        month: monthOf(t, record.projectedMonth),
      });
    case "no_pace":
      return t("No pace yet");
  }
}

/** A pace is only read from complete months, so a new goal says why it has none. */
function paceOf(t: Translate, record: GoalRecord): string {
  if (record.monthlyPace > 0) {
    return t("{monthlyPace} / month", { monthlyPace: formatMoney(record.monthlyPace, record.currency) });
  }
  return record.status === "achieved" ? t("Fully funded") : t("Pace after a full month");
}

function neededOf(t: Translate, record: GoalRecord): string {
  return record.requiredMonthly > 0
    ? t("Needs {requiredMonthly} / month", { requiredMonthly: formatMoney(record.requiredMonthly, record.currency) })
    : "";
}

function toDraft(record: GoalRecord): GoalDraft {
  return {
    id: record.id,
    name: record.name,
    icon: record.icon === "" ? DEFAULT_GOAL_ICON : record.icon,
    walletId: record.walletId,
    currency: record.currency,
    targetAmount: formatFigure(record.targetAmount, record.currency),
    targetDate: record.targetDate,
    openingAmount: "",
  };
}

function toCard(t: Translate, record: GoalRecord): GoalCard {
  return {
    id: record.id,
    name: record.name,
    icon: record.icon === "" ? DEFAULT_GOAL_ICON : record.icon,
    wallet: record.walletName,
    deadline: record.targetDate
      ? t("Target {targetDate}", { targetDate: monthOf(t, record.targetDate) })
      : t("No target date"),
    percent: `${record.percent}%`,
    percentValue: record.percent,
    saved: formatMoney(record.saved, record.currency),
    target: formatMoney(record.targetAmount, record.currency),
    pace: paceOf(t, record),
    needed: neededOf(t, record),
    eta: etaOf(t, record),
    etaTone: STATUS_TONE[record.status],
    isAchieved: record.status === "achieved",
    currency: record.currency,
    savedAmount: record.saved,
    draft: toDraft(record),
  };
}

function toStats(t: Translate, overview: GoalOverviewRecord): readonly MiniStat[] {
  const share =
    overview.totalTarget > 0
      ? Math.floor((overview.totalSaved * 100) / overview.totalTarget)
      : 0;

  return [
    {
      id: "saved",
      label: t("Saved toward goals"),
      value: formatMoney(overview.totalSaved, overview.currency),
      tone: "text",
      note:
        overview.uncountedGoals > 0
          ? t("{uncountedGoals} in another currency, not counted here", { uncountedGoals: plural(t, overview.uncountedGoals, "goal") })
          : t("{share}% of {totalTarget}", { share, totalTarget: formatMoney(overview.totalTarget, overview.currency) }),
    },
    {
      id: "active",
      label: t("Goals in progress"),
      value: String(overview.activeCount),
      tone: "text",
      note: t("{achievedCount} reached", { achievedCount: overview.achievedCount }),
    },
    {
      id: "streak",
      label: t("Savings streak"),
      value: plural(t, overview.streak.length, "month"),
      tone: overview.streak.length > 0 ? "income" : "muted",
      note: t("keeping {percent}% of income or more", { percent: overview.streak.percent }),
    },
  ];
}

const MONTH_INITIAL_LENGTH = 1;

const STATE_NOTE: Readonly<Record<SavingsMonthState, string>> = {
  kept: "kept enough",
  missed: "kept less",
  no_income: "no income recorded",
  in_progress: "this month, still open",
};

function toStreakMonth(t: Translate, month: SavingsMonthRecord): StreakMonth {
  const name = monthOf(t, month.start);
  return {
    id: month.start,
    label: name.slice(0, MONTH_INITIAL_LENGTH),
    title: `${name} · ${t(STATE_NOTE[month.state])}`,
    state: month.state,
  };
}

/** The first month of the current run, or "" when there is none. */
function runStart(t: Translate, months: readonly SavingsMonthRecord[], length: number): string {
  if (length === 0) {
    return "";
  }
  const kept = months.filter((month) => month.state === "kept");
  const first = kept[kept.length - length];
  return first ? monthOf(t, first.start).split(" ")[0] : "";
}

function toStreak(t: Translate, overview: GoalOverviewRecord): SavingsStreakPanel {
  const { length, percent, months } = overview.streak;
  const since = runStart(t, months, length);

  const body =
    length > 0
      ? t("You have kept at least {percent}% of your income every month since {since}.", { percent, since })
      : t("A month counts once at least {percent}% of what came in stays — record income and spending to start a run.", { percent });

  return {
    headline: plural(t, length, "month"),
    body,
    months: months.map((item) => toStreakMonth(t, item)),
  };
}

function blankDraft(wallets: readonly WalletChoice[]): GoalDraft | null {
  const [wallet] = wallets;
  if (!wallet) {
    return null;
  }
  return {
    id: "",
    name: "",
    icon: DEFAULT_GOAL_ICON,
    walletId: wallet.value,
    currency: wallet.currency,
    targetAmount: "",
    targetDate: "",
    openingAmount: "",
  };
}

/**
 * The cards and the totals above them are awaited together and fail together,
 * for the reason the budgets screen does: the header states their sum. The
 * wallet options only feed the form.
 */
export async function getGoalsScreen(): Promise<GoalsScreen> {
  const t = await getT();
  const accessToken = await requireAccessToken();
  const today = todayInJakarta();

  const [listed, overview, walletOptions] = await Promise.all([
    listGoals(accessToken, today),
    fetchGoalOverview(accessToken, today),
    fetchWalletOptions(accessToken),
  ]);

  const wallets = walletOptions.ok
    ? walletOptions.data.map((option) => ({
        value: option.id,
        label: option.name,
        currency: option.currency,
      }))
    : [];

  const form = { wallets, draft: blankDraft(wallets), today };

  if (!listed.ok || !overview.ok) {
    return {
      ...form,
      cards: [],
      stats: [],
      streak: null,
      subtitle: t("Your goals could not be read"),
      error: listed.ok ? (overview.ok ? "" : errorText(t, overview.error)) : errorText(t, listed.error),
    };
  }

  const cards = listed.data.map((item) => toCard(t, item));
  return {
    ...form,
    cards,
    stats: toStats(t, overview.data),
    streak: toStreak(t, overview.data),
    subtitle:
      cards.length === 0
        ? t("Name something worth saving for")
        : t("{count} · {totalSaved} put aside", { count: plural(t, cards.length, "goal"), totalSaved: formatMoney(overview.data.totalSaved, overview.data.currency) }),
    error: "",
  };
}

/** How many months the savings streak has run, for the insights screen to quote. */
export async function getSavingsStreak(): Promise<GoalOverviewRecord["streak"] | null> {
  const accessToken = await requireAccessToken();
  const overview = await fetchGoalOverview(accessToken, todayInJakarta());
  return overview.ok ? overview.data.streak : null;
}
