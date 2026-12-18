/** The shared budget forms' contract: every name is the backend's own json tag. */
export const SHARED_FIELD = {
  /** The form's own: which budget, category, member or entry a form acts on. */
  budgetId: "budget_id",
  id: "id",
  name: "name",
  currency: "currency",
  email: "email",
  monthlyLimit: "monthly_limit",
  kind: "kind",
  categoryId: "category_id",
  amount: "amount",
  occurredOn: "occurred_on",
  note: "note",
} as const;

export const SHARED_NAME_MAX_LENGTH = 100;
export const SHARED_NOTE_MAX_LENGTH = 255;
export const SHARED_EMAIL_MAX_LENGTH = 255;

export const SHARED_ROLES = ["owner", "member"] as const;
export type SharedRole = (typeof SHARED_ROLES)[number];

export const SHARED_MEMBER_STATUSES = ["active", "invited"] as const;
export type SharedMemberStatus = (typeof SHARED_MEMBER_STATUSES)[number];

export const SHARED_ENTRY_KINDS = ["expense", "contribution"] as const;
export type SharedEntryKind = (typeof SHARED_ENTRY_KINDS)[number];

export const SHARED_ENTRY_KIND_LABEL: Readonly<Record<SharedEntryKind, string>> = {
  expense: "Spent",
  contribution: "Put in",
};

export function parseSharedEntryKind(value: string): SharedEntryKind {
  return SHARED_ENTRY_KINDS.find((kind) => kind === value) ?? "expense";
}

/** The query param that picks one budget when the account is on several. */
export const SHARED_BUDGET_PARAM = "budget";

/** The query param that opens an earlier month, as `YYYY-MM`; absent is this month. */
export const SHARED_MONTH_PARAM = "month";

export const SHARED_PATH = "/shared";

const MONTH_LENGTH = "YYYY-MM".length;

/** The `YYYY-MM` an ISO day falls in. */
export function monthKeyOf(isoDay: string): string {
  return isoDay.slice(0, MONTH_LENGTH);
}

/** One budget's screen; `month` is left out for the current one. */
export function sharedHref(budgetId: string, month = ""): string {
  const query = new URLSearchParams({ [SHARED_BUDGET_PARAM]: budgetId });
  if (month) {
    query.set(SHARED_MONTH_PARAM, month);
  }
  return `${SHARED_PATH}?${query.toString()}`;
}
