"use server";

import { revalidatePath } from "next/cache";

import {
  acceptSharedInvite,
  addSharedEntry,
  createSharedBudget,
  declineSharedInvite,
  deleteSharedBudget,
  deleteSharedCategory,
  deleteSharedEntry,
  inviteSharedMember,
  leaveSharedBudget,
  removeSharedMember,
  renameSharedBudget,
  saveSharedCategory,
} from "@/lib/api/shared";
import {
  failureState,
  localFailureState,
  noticeState,
  type AuthFormState,
} from "@/lib/auth/form-state";
import { requireAccessToken } from "@/lib/auth/session";
import { parseIsoDate, todayInJakarta } from "@/lib/dates";
import { formatMoney, parseFigure } from "@/lib/format";
import {
  SHARED_ENTRY_KIND_LABEL,
  SHARED_FIELD,
  SHARED_PATH,
  parseSharedEntryKind,
} from "@/lib/shared-fields";
import { parseCurrency } from "@/lib/wallet-fields";
import type { ApiResult } from "@/types/api";
import { getT } from "@/lib/i18n/server";
import type { Translate } from "@/lib/i18n/translate";

/** The shared budget screen's mutations, over the live `/shared-budgets` endpoints. */

const CHECK_FIELDS = "Check the highlighted fields and try again.";
const NAME_ERROR = "Give it a name.";
const EMAIL_ERROR = "Enter the email address to invite.";
const LIMIT_ERROR = "Enter the monthly limit as a number above zero.";
const AMOUNT_ERROR = "Enter the amount as a number above zero.";
const CATEGORY_ERROR = "Pick the category this was spent on.";
const DATE_ERROR = "Pick a date.";

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function revalidateShared(): void {
  revalidatePath(SHARED_PATH);
}

/** "" means it went through; otherwise the sentence to show. */
async function settle(t: Translate, call: (accessToken: string) => Promise<ApiResult<unknown>>): Promise<string> {
  const accessToken = await requireAccessToken();
  const result = await call(accessToken);
  if (!result.ok) {
    return failureState(t, result.error).error;
  }
  revalidateShared();
  return "";
}

/* ── the budget ────────────────────────────────────────────────────────── */

/** The new budget's id rides back in `values`, so the form can open it. */
export async function createSharedBudgetAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const t = await getT();
  const name = text(formData, SHARED_FIELD.name);
  const currency = parseCurrency(text(formData, SHARED_FIELD.currency));
  const values = { [SHARED_FIELD.name]: name, [SHARED_FIELD.budgetId]: "" };

  if (name === "") {
    return localFailureState(t(CHECK_FIELDS), { [SHARED_FIELD.name]: t(NAME_ERROR) }, values);
  }

  const accessToken = await requireAccessToken();
  const result = await createSharedBudget(accessToken, todayInJakarta(), { name, currency });
  if (!result.ok) {
    return failureState(t, result.error, values);
  }

  revalidateShared();
  return noticeState(t("{name} created. Invite someone to share it.", { name: result.data.name }), {
    [SHARED_FIELD.budgetId]: result.data.id,
  });
}

export async function renameSharedBudgetAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const t = await getT();
  const budgetId = text(formData, SHARED_FIELD.budgetId);
  const name = text(formData, SHARED_FIELD.name);
  const values = { [SHARED_FIELD.budgetId]: budgetId, [SHARED_FIELD.name]: name };

  if (name === "") {
    return localFailureState(t(CHECK_FIELDS), { [SHARED_FIELD.name]: t(NAME_ERROR) }, values);
  }

  const accessToken = await requireAccessToken();
  const result = await renameSharedBudget(accessToken, todayInJakarta(), budgetId, name);
  if (!result.ok) {
    return failureState(t, result.error, values);
  }

  revalidateShared();
  return noticeState(t("Renamed to {name}.", { name: result.data.name }), values);
}

export async function deleteSharedBudgetAction(budgetId: string): Promise<string> {
  const t = await getT();
  return settle(t, (accessToken) => deleteSharedBudget(accessToken, budgetId));
}

export async function leaveSharedBudgetAction(budgetId: string): Promise<string> {
  const t = await getT();
  return settle(t, (accessToken) => leaveSharedBudget(accessToken, budgetId));
}

/* ── members and invitations ───────────────────────────────────────────── */

export async function inviteMemberAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const t = await getT();
  const budgetId = text(formData, SHARED_FIELD.budgetId);
  const email = text(formData, SHARED_FIELD.email);
  const values = { [SHARED_FIELD.budgetId]: budgetId, [SHARED_FIELD.email]: email };

  if (email === "") {
    return localFailureState(t(CHECK_FIELDS), { [SHARED_FIELD.email]: t(EMAIL_ERROR) }, values);
  }

  const accessToken = await requireAccessToken();
  const result = await inviteSharedMember(accessToken, budgetId, email);
  if (!result.ok) {
    return failureState(t, result.error, values);
  }

  revalidateShared();
  return noticeState(
    t("Invitation sent to {email}. It shows on their Shared screen once they sign in.", { email: result.data.email }),
    { [SHARED_FIELD.budgetId]: budgetId },
  );
}

export async function removeMemberAction(budgetId: string, memberId: string): Promise<string> {
  const t = await getT();
  return settle(t, (accessToken) => removeSharedMember(accessToken, budgetId, memberId));
}

export type InviteAnswer = {
  readonly error: string;
  /** The budget just joined, to open it; "" otherwise. */
  readonly budgetId: string;
};

export async function acceptInviteAction(inviteId: string): Promise<InviteAnswer> {
  const t = await getT();
  const accessToken = await requireAccessToken();
  const result = await acceptSharedInvite(accessToken, inviteId);
  if (!result.ok) {
    return { error: failureState(t, result.error).error, budgetId: "" };
  }
  revalidateShared();
  return { error: "", budgetId: result.data.id };
}

export async function declineInviteAction(inviteId: string): Promise<string> {
  const t = await getT();
  return settle(t, (accessToken) => declineSharedInvite(accessToken, inviteId));
}

/* ── categories ────────────────────────────────────────────────────────── */

export async function saveSharedCategoryAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const t = await getT();
  const budgetId = text(formData, SHARED_FIELD.budgetId);
  const id = text(formData, SHARED_FIELD.id);
  const name = text(formData, SHARED_FIELD.name);
  const currency = parseCurrency(text(formData, SHARED_FIELD.currency));
  const typedLimit = text(formData, SHARED_FIELD.monthlyLimit);
  const values = {
    [SHARED_FIELD.id]: id,
    [SHARED_FIELD.name]: name,
    [SHARED_FIELD.monthlyLimit]: typedLimit,
  };

  const limit = parseFigure(typedLimit, currency);
  const fieldErrors: Record<string, string> = {};
  if (name === "") {
    fieldErrors[SHARED_FIELD.name] = t(NAME_ERROR);
  }
  if (limit === null || limit <= 0) {
    fieldErrors[SHARED_FIELD.monthlyLimit] = t(LIMIT_ERROR);
  }
  if (limit === null || Object.keys(fieldErrors).length > 0) {
    return localFailureState(t(CHECK_FIELDS), fieldErrors, values);
  }

  const accessToken = await requireAccessToken();
  const result = await saveSharedCategory(accessToken, budgetId, id, { name, monthlyLimit: limit });
  if (!result.ok) {
    return failureState(t, result.error, values);
  }

  revalidateShared();
  const saved = {
    name: result.data.name,
    limit: formatMoney(result.data.monthlyLimit, currency),
  };
  const notice = id
    ? t("{name} updated · {limit} a month.", saved)
    : t("{name} added · {limit} a month.", saved);
  return noticeState(notice, {
    [SHARED_FIELD.id]: id,
  });
}

export async function deleteSharedCategoryAction(budgetId: string, categoryId: string): Promise<string> {
  const t = await getT();
  return settle(t, (accessToken) =>
    deleteSharedCategory(accessToken, todayInJakarta(), budgetId, categoryId),
  );
}

/* ── entries ───────────────────────────────────────────────────────────── */

/** The day rides back in `values`, so the form can open the month it was filed in. */
export async function addSharedEntryAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const t = await getT();
  const budgetId = text(formData, SHARED_FIELD.budgetId);
  const kind = parseSharedEntryKind(text(formData, SHARED_FIELD.kind));
  const categoryId = text(formData, SHARED_FIELD.categoryId);
  const occurredOn = text(formData, SHARED_FIELD.occurredOn);
  const currency = parseCurrency(text(formData, SHARED_FIELD.currency));
  const typedAmount = text(formData, SHARED_FIELD.amount);
  const values = {
    [SHARED_FIELD.budgetId]: budgetId,
    [SHARED_FIELD.amount]: typedAmount,
  };

  const amount = parseFigure(typedAmount, currency);
  const fieldErrors: Record<string, string> = {};
  if (amount === null || amount <= 0) {
    fieldErrors[SHARED_FIELD.amount] = t(AMOUNT_ERROR);
  }
  if (kind === "expense" && categoryId === "") {
    fieldErrors[SHARED_FIELD.categoryId] = t(CATEGORY_ERROR);
  }
  if (!parseIsoDate(occurredOn)) {
    fieldErrors[SHARED_FIELD.occurredOn] = t(DATE_ERROR);
  }
  if (amount === null || Object.keys(fieldErrors).length > 0) {
    return localFailureState(t(CHECK_FIELDS), fieldErrors, values);
  }

  const accessToken = await requireAccessToken();
  const result = await addSharedEntry(accessToken, todayInJakarta(), budgetId, {
    kind,
    categoryId,
    amount,
    occurredOn,
    note: text(formData, SHARED_FIELD.note),
  });
  if (!result.ok) {
    return failureState(t, result.error, values);
  }

  revalidateShared();
  const where = result.data.categoryName ? ` · ${result.data.categoryName}` : "";
  return noticeState(
    t("{kind} {amount}{where} recorded.", { kind: t(SHARED_ENTRY_KIND_LABEL[kind]), amount: formatMoney(amount, currency), where }),
    { [SHARED_FIELD.budgetId]: budgetId, [SHARED_FIELD.occurredOn]: occurredOn },
  );
}

export async function deleteSharedEntryAction(budgetId: string, entryId: string): Promise<string> {
  const t = await getT();
  return settle(t, (accessToken) => deleteSharedEntry(accessToken, budgetId, entryId));
}
