"use server";

import { revalidatePath } from "next/cache";

import {
  addGoalContribution,
  createGoal,
  deleteGoal,
  deleteGoalContribution,
  listGoalContributions,
  updateGoal,
} from "@/lib/api/goals";
import { knownIconOrBlank } from "@/lib/api/icon-key";
import {
  failureState,
  localFailureState,
  noticeState,
  type AuthFormState,
} from "@/lib/auth/form-state";
import { requireAccessToken } from "@/lib/auth/session";
import { formatDayMonth, parseIsoDate, todayInJakarta } from "@/lib/dates";
import { formatMoney, formatSignedMoney, parseFigure } from "@/lib/format";
import { GOAL_FIELD, parseDirection } from "@/lib/goal-fields";
import { parseCurrency } from "@/lib/wallet-fields";
import type { CurrencyCode } from "@/types/ledger";
import { getT } from "@/lib/i18n/server";

/** The goals screen's mutations, over the live `/goals` endpoints. */

/** A goal's figures feed the reminders it raises, so both screens go stale together. */
const GOAL_PATHS = ["/goals", "/reminders", "/insights"];

const CHECK_FIELDS = "Check the highlighted fields and try again.";
const NAME_ERROR = "Give this goal a name.";
const TARGET_ERROR = "Enter the target as a number above zero.";
const OPENING_ERROR = "Enter what is already saved as a number, or leave it blank.";
const AMOUNT_ERROR = "Enter the amount as a number above zero.";
const DATE_ERROR = "Pick a date.";

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function revalidateGoals(): void {
  for (const path of GOAL_PATHS) {
    revalidatePath(path);
  }
}

/** A positive figure in the form's currency, or null when it cannot be read as one. */
function readPositive(formData: FormData, key: string, currency: CurrencyCode): number | null {
  const amount = parseFigure(text(formData, key), currency);
  return amount !== null && amount > 0 ? amount : null;
}

/** Blank is 0; anything typed has to read as a figure. */
function readOpening(formData: FormData, currency: CurrencyCode): number | null {
  const typed = text(formData, GOAL_FIELD.openingAmount);
  if (typed === "") {
    return 0;
  }
  const amount = parseFigure(typed, currency);
  return amount !== null && amount >= 0 ? amount : null;
}

export async function saveGoalAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const t = await getT();
  const id = text(formData, GOAL_FIELD.id);
  const name = text(formData, GOAL_FIELD.name);
  const targetDate = text(formData, GOAL_FIELD.targetDate);
  const currency = parseCurrency(text(formData, GOAL_FIELD.currency));
  const values = {
    [GOAL_FIELD.id]: id,
    [GOAL_FIELD.name]: name,
    [GOAL_FIELD.targetAmount]: text(formData, GOAL_FIELD.targetAmount),
    [GOAL_FIELD.openingAmount]: text(formData, GOAL_FIELD.openingAmount),
  };

  const targetAmount = readPositive(formData, GOAL_FIELD.targetAmount, currency);
  const openingAmount = id ? 0 : readOpening(formData, currency);

  const fieldErrors: Record<string, string> = {};
  if (name === "") {
    fieldErrors[GOAL_FIELD.name] = t(NAME_ERROR);
  }
  if (targetAmount === null) {
    fieldErrors[GOAL_FIELD.targetAmount] = t(TARGET_ERROR);
  }
  if (openingAmount === null) {
    fieldErrors[GOAL_FIELD.openingAmount] = t(OPENING_ERROR);
  }
  if (targetDate !== "" && !parseIsoDate(targetDate)) {
    fieldErrors[GOAL_FIELD.targetDate] = t(DATE_ERROR);
  }
  if (targetAmount === null || openingAmount === null || Object.keys(fieldErrors).length > 0) {
    return localFailureState(t(CHECK_FIELDS), fieldErrors, values);
  }

  const input = {
    walletId: text(formData, GOAL_FIELD.wallet),
    name,
    icon: knownIconOrBlank(text(formData, GOAL_FIELD.icon)),
    targetAmount,
    targetDate,
  };

  const accessToken = await requireAccessToken();
  const today = todayInJakarta();
  const result = id
    ? await updateGoal(accessToken, today, id, input)
    : await createGoal(accessToken, today, { ...input, openingAmount });
  if (!result.ok) {
    return failureState(t, result.error, values);
  }

  revalidateGoals();
  return noticeState(
    id
      ? t("{name} updated.", { name: result.data.name })
      : t("{name} created.", { name: result.data.name }),
  );
}

/** "" means it went through. */
export async function deleteGoalAction(id: string): Promise<string> {
  const t = await getT();
  if (!id) {
    return "";
  }

  const accessToken = await requireAccessToken();
  const result = await deleteGoal(accessToken, id);
  if (!result.ok) {
    return failureState(t, result.error).error;
  }

  revalidateGoals();
  return "";
}

/** Puts money aside, or takes it back out: the direction signs the typed magnitude. */
export async function addContributionAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const t = await getT();
  const id = text(formData, GOAL_FIELD.id);
  const contributedOn = text(formData, GOAL_FIELD.contributedOn);
  const currency = parseCurrency(text(formData, GOAL_FIELD.currency));
  const direction = parseDirection(text(formData, GOAL_FIELD.direction));
  const values = {
    [GOAL_FIELD.id]: id,
    [GOAL_FIELD.amount]: text(formData, GOAL_FIELD.amount),
  };

  const amount = readPositive(formData, GOAL_FIELD.amount, currency);
  const fieldErrors: Record<string, string> = {};
  if (amount === null) {
    fieldErrors[GOAL_FIELD.amount] = t(AMOUNT_ERROR);
  }
  if (!parseIsoDate(contributedOn)) {
    fieldErrors[GOAL_FIELD.contributedOn] = t(DATE_ERROR);
  }
  if (amount === null || Object.keys(fieldErrors).length > 0) {
    return localFailureState(t(CHECK_FIELDS), fieldErrors, values);
  }

  const signed = direction === "out" ? -amount : amount;
  const accessToken = await requireAccessToken();
  const result = await addGoalContribution(accessToken, todayInJakarta(), id, {
    amount: signed,
    contributedOn,
    note: text(formData, GOAL_FIELD.note),
  });
  if (!result.ok) {
    return failureState(t, result.error, values);
  }

  revalidateGoals();
  const moved = {
    amount: formatMoney(amount, currency),
    name: result.data.name,
  };
  return noticeState(
    direction === "out"
      ? t("{amount} taken out of {name}.", moved)
      : t("{amount} put toward {name}.", moved),
  );
}

export type ContributionLine = {
  readonly id: string;
  readonly amount: string;
  readonly isWithdrawal: boolean;
  readonly date: string;
  readonly note: string;
};

export type ContributionHistory = {
  readonly items: readonly ContributionLine[];
  readonly error: string;
};

/** The edit sheet's history, read when it opens rather than with every card. */
export async function loadContributionsAction(
  id: string,
  currency: CurrencyCode,
): Promise<ContributionHistory> {
  const t = await getT();
  const accessToken = await requireAccessToken();
  const result = await listGoalContributions(accessToken, id);
  if (!result.ok) {
    return { items: [], error: failureState(t, result.error).error };
  }

  return {
    items: result.data.map((item) => ({
      id: item.id,
      amount: formatSignedMoney(item.amount, currency),
      isWithdrawal: item.amount < 0,
      date: formatDayMonth(t, item.contributedOn),
      note: item.note,
    })),
    error: "",
  };
}

/** "" means it went through. */
export async function deleteContributionAction(
  goalId: string,
  contributionId: string,
): Promise<string> {
  const t = await getT();
  const accessToken = await requireAccessToken();
  const result = await deleteGoalContribution(
    accessToken,
    todayInJakarta(),
    goalId,
    contributionId,
  );
  if (!result.ok) {
    return failureState(t, result.error).error;
  }

  revalidateGoals();
  return "";
}
