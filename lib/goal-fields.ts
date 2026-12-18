import type { IconName } from "@/components/ui/icon-sprite";
import { withCurrent, type IconKey } from "@/lib/icon-choice";

/** The goal form's contract: every name is the backend's own json tag. */
export const GOAL_FIELD = {
  id: "id",
  name: "name",
  icon: "icon",
  wallet: "wallet_id",
  targetAmount: "target_amount",
  targetDate: "target_date",
  openingAmount: "opening_amount",
  /** The form's own: the picked wallet's currency, which every amount is read in. */
  currency: "currency",
  /** The contribution sheet's own. */
  direction: "direction",
  amount: "amount",
  contributedOn: "contributed_on",
  note: "note",
} as const;

export const GOAL_STATUSES = [
  "achieved",
  "on_track",
  "behind",
  "overdue",
  "in_progress",
  "no_pace",
] as const;

export type GoalStatus = (typeof GOAL_STATUSES)[number];

export const SAVINGS_MONTH_STATES = [
  "kept",
  "missed",
  "no_income",
  "in_progress",
] as const;

export type SavingsMonthState = (typeof SAVINGS_MONTH_STATES)[number];

export const CONTRIBUTION_DIRECTIONS = ["in", "out"] as const;
export type ContributionDirection = (typeof CONTRIBUTION_DIRECTIONS)[number];

export function parseDirection(value: string): ContributionDirection {
  return value === "out" ? "out" : "in";
}

export const GOAL_ICON_CHOICES: readonly IconName[] = [
  "flag",
  "home",
  "shield",
  "monitor",
  "car",
  "heart",
  "gift",
  "globe",
  "target",
  "phone",
];

export const DEFAULT_GOAL_ICON: IconName = "flag";

export function goalIconChoices(current: IconKey): readonly IconKey[] {
  return withCurrent(GOAL_ICON_CHOICES, current);
}

export const GOAL_NAME_MAX_LENGTH = 100;
export const GOAL_NOTE_MAX_LENGTH = 255;
