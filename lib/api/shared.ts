import { apiRequest, withParsed, withQuery, withoutData } from "@/lib/api/client";
import { isRecord, readBoolean, readEnum, readNumber, readString } from "@/lib/api/parse";
import {
  SHARED_ENTRY_KINDS,
  SHARED_MEMBER_STATUSES,
  SHARED_ROLES,
  type SharedEntryKind,
  type SharedMemberStatus,
  type SharedRole,
} from "@/lib/shared-fields";
import { CURRENCY_ORDER } from "@/lib/wallet-fields";
import type { ApiResult } from "@/types/api";
import type { CurrencyCode } from "@/types/ledger";

/**
 * The `/shared-budgets` endpoints.
 *
 * A shared budget is a small ledger several accounts keep together: members
 * record money put into the pot and money spent from it, per shared category.
 * Every figure — spent, contributed, the balance, each member's share and each
 * category's — is summed by the backend over the month the `?date=` this
 * client sends falls in. Nothing on this side adds them up again.
 */

const SHARED = "/shared-budgets";
const INVITES = `${SHARED}/invites`;

export type SharedBudgetSummary = {
  readonly id: string;
  readonly name: string;
  readonly currency: CurrencyCode;
  readonly role: SharedRole;
  readonly activeMembers: number;
};

export type SharedCategoryRecord = {
  readonly id: string;
  readonly name: string;
  readonly monthlyLimit: number;
  readonly spent: number;
  /** A whole percentage, floored by the backend. */
  readonly usedPercent: number;
};

export type SharedMemberRecord = {
  readonly id: string;
  /** "" for somebody invited who has not taken it up — they have no account name yet. */
  readonly name: string;
  readonly email: string;
  readonly role: SharedRole;
  readonly status: SharedMemberStatus;
  readonly isYou: boolean;
  readonly contributed: number;
  readonly spent: number;
  /** When they joined, or when the invitation went out. */
  readonly since: string;
};

export type SharedBudgetRecord = {
  readonly id: string;
  readonly name: string;
  readonly currency: CurrencyCode;
  readonly role: SharedRole;
  /** The first of the month every figure is summed over. */
  readonly month: string;
  /** The sum of the categories' limits. */
  readonly limit: number;
  readonly spent: number;
  readonly contributed: number;
  /** Contributed minus spent; negative when the pot is overspent. */
  readonly balance: number;
  readonly usedPercent: number;
  /** Recorded this month by people no longer on the budget. */
  readonly formerSpent: number;
  readonly formerContributed: number;
  readonly activeMembers: number;
  readonly categories: readonly SharedCategoryRecord[];
  readonly members: readonly SharedMemberRecord[];
};

export type SharedInviteRecord = {
  readonly id: string;
  readonly budgetId: string;
  readonly budgetName: string;
  readonly currency: CurrencyCode;
  readonly ownerName: string;
  readonly invitedAt: string;
};

export type SharedEntryRecord = {
  readonly id: string;
  readonly kind: SharedEntryKind;
  readonly categoryName: string;
  readonly memberName: string;
  /** Always positive; the kind says which way it went. */
  readonly amount: number;
  readonly occurredOn: string;
  readonly note: string;
  readonly canDelete: boolean;
};

function readCount(raw: Record<string, unknown>, key: string): number {
  return readNumber(raw, key) ?? 0;
}

function parseList<T>(raw: unknown, parse: (entry: unknown) => T | null): readonly T[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const items: T[] = [];
  for (const entry of raw) {
    const item = parse(entry);
    if (item) {
      items.push(item);
    }
  }
  return items;
}

/** Every record here is keyed by an id; one without it is not a record. */
function withId(raw: unknown): { readonly raw: Record<string, unknown>; readonly id: string } | null {
  if (!isRecord(raw)) {
    return null;
  }
  const id = readString(raw, "id");
  return id ? { raw, id } : null;
}

function parseSummary(value: unknown): SharedBudgetSummary | null {
  const found = withId(value);
  if (!found) {
    return null;
  }
  const { raw, id } = found;
  return {
    id,
    name: readString(raw, "name") ?? "",
    currency: readEnum(raw, "currency", CURRENCY_ORDER, "IDR"),
    role: readEnum(raw, "role", SHARED_ROLES, "member"),
    activeMembers: readCount(raw, "active_members"),
  };
}

function parseCategory(value: unknown): SharedCategoryRecord | null {
  const found = withId(value);
  if (!found) {
    return null;
  }
  const { raw, id } = found;
  return {
    id,
    name: readString(raw, "name") ?? "",
    monthlyLimit: readCount(raw, "monthly_limit"),
    spent: readCount(raw, "spent"),
    usedPercent: readCount(raw, "used_percent"),
  };
}

function parseMember(value: unknown): SharedMemberRecord | null {
  const found = withId(value);
  if (!found) {
    return null;
  }
  const { raw, id } = found;
  return {
    id,
    name: readString(raw, "name") ?? "",
    email: readString(raw, "email") ?? "",
    role: readEnum(raw, "role", SHARED_ROLES, "member"),
    status: readEnum(raw, "status", SHARED_MEMBER_STATUSES, "invited"),
    isYou: readBoolean(raw, "is_you"),
    contributed: readCount(raw, "contributed"),
    spent: readCount(raw, "spent"),
    since: readString(raw, "since") ?? "",
  };
}

function parseBudget(value: unknown): SharedBudgetRecord | null {
  const found = withId(value);
  if (!found) {
    return null;
  }
  const { raw, id } = found;
  return {
    id,
    name: readString(raw, "name") ?? "",
    currency: readEnum(raw, "currency", CURRENCY_ORDER, "IDR"),
    role: readEnum(raw, "role", SHARED_ROLES, "member"),
    month: readString(raw, "month") ?? "",
    limit: readCount(raw, "limit"),
    spent: readCount(raw, "spent"),
    contributed: readCount(raw, "contributed"),
    balance: readCount(raw, "balance"),
    usedPercent: readCount(raw, "used_percent"),
    formerSpent: readCount(raw, "former_spent"),
    formerContributed: readCount(raw, "former_contributed"),
    activeMembers: readCount(raw, "active_members"),
    categories: parseList(raw.categories, parseCategory),
    members: parseList(raw.members, parseMember),
  };
}

function parseInvite(value: unknown): SharedInviteRecord | null {
  const found = withId(value);
  if (!found) {
    return null;
  }
  const { raw, id } = found;
  return {
    id,
    budgetId: readString(raw, "budget_id") ?? "",
    budgetName: readString(raw, "budget_name") ?? "",
    currency: readEnum(raw, "currency", CURRENCY_ORDER, "IDR"),
    ownerName: readString(raw, "owner_name") ?? "",
    invitedAt: readString(raw, "invited_at") ?? "",
  };
}

function parseEntry(value: unknown): SharedEntryRecord | null {
  const found = withId(value);
  if (!found) {
    return null;
  }
  const { raw, id } = found;
  return {
    id,
    kind: readEnum(raw, "kind", SHARED_ENTRY_KINDS, "expense"),
    categoryName: readString(raw, "category_name") ?? "",
    memberName: readString(raw, "member_name") ?? "",
    amount: readCount(raw, "amount"),
    occurredOn: readString(raw, "occurred_on") ?? "",
    note: readString(raw, "note") ?? "",
    canDelete: readBoolean(raw, "can_delete"),
  };
}

/* ── reads ─────────────────────────────────────────────────────────────── */

/** GET /shared-budgets — every budget the account is a member of, oldest first. */
export async function listSharedBudgets(
  accessToken: string,
): Promise<ApiResult<readonly SharedBudgetSummary[]>> {
  const result = await apiRequest({ path: SHARED, method: "GET", accessToken });
  return result.ok ? { ...result, data: parseList(result.data, parseSummary) } : result;
}

/** GET /shared-budgets/{id}?date= — the figures of the month `date` falls in. */
export async function fetchSharedBudget(
  accessToken: string,
  date: string,
  id: string,
): Promise<ApiResult<SharedBudgetRecord>> {
  return withParsed(
    await apiRequest({
      path: withQuery(`${SHARED}/${id}`, { date }),
      method: "GET",
      accessToken,
    }),
    parseBudget,
  );
}

/** GET /shared-budgets/{id}/entries?date= — that month's, newest first. */
export async function listSharedEntries(
  accessToken: string,
  date: string,
  id: string,
): Promise<ApiResult<readonly SharedEntryRecord[]>> {
  const result = await apiRequest({
    path: withQuery(`${SHARED}/${id}/entries`, { date }),
    method: "GET",
    accessToken,
  });
  return result.ok ? { ...result, data: parseList(result.data, parseEntry) } : result;
}

/** GET /shared-budgets/invites — open invitations addressed to this account's email. */
export async function listSharedInvites(
  accessToken: string,
): Promise<ApiResult<readonly SharedInviteRecord[]>> {
  const result = await apiRequest({ path: INVITES, method: "GET", accessToken });
  return result.ok ? { ...result, data: parseList(result.data, parseInvite) } : result;
}

/* ── the budget ────────────────────────────────────────────────────────── */

/** POST /shared-budgets — the caller becomes its owner. */
export async function createSharedBudget(
  accessToken: string,
  today: string,
  input: { readonly name: string; readonly currency: CurrencyCode },
): Promise<ApiResult<SharedBudgetRecord>> {
  return withParsed(
    await apiRequest({
      path: withQuery(SHARED, { date: today }),
      method: "POST",
      accessToken,
      body: { name: input.name, currency: input.currency },
    }),
    parseBudget,
  );
}

/** PATCH /shared-budgets/{id} */
export async function renameSharedBudget(
  accessToken: string,
  today: string,
  id: string,
  name: string,
): Promise<ApiResult<SharedBudgetRecord>> {
  return withParsed(
    await apiRequest({
      path: withQuery(`${SHARED}/${id}`, { date: today }),
      method: "PATCH",
      accessToken,
      body: { name },
    }),
    parseBudget,
  );
}

/** DELETE /shared-budgets/{id} — gone for every member. */
export async function deleteSharedBudget(
  accessToken: string,
  id: string,
): Promise<ApiResult<null>> {
  return withoutData(
    await apiRequest({ path: `${SHARED}/${id}`, method: "DELETE", accessToken }),
  );
}

/** POST /shared-budgets/{id}/leave */
export async function leaveSharedBudget(
  accessToken: string,
  id: string,
): Promise<ApiResult<null>> {
  return withoutData(
    await apiRequest({ path: `${SHARED}/${id}/leave`, method: "POST", accessToken }),
  );
}

/* ── members and invitations ───────────────────────────────────────────── */

/** POST /shared-budgets/{id}/members */
export async function inviteSharedMember(
  accessToken: string,
  id: string,
  email: string,
): Promise<ApiResult<SharedMemberRecord>> {
  return withParsed(
    await apiRequest({
      path: `${SHARED}/${id}/members`,
      method: "POST",
      accessToken,
      body: { email },
    }),
    parseMember,
  );
}

/** DELETE /shared-budgets/{id}/members/{memberId} — a member, or an open invitation. */
export async function removeSharedMember(
  accessToken: string,
  id: string,
  memberId: string,
): Promise<ApiResult<null>> {
  return withoutData(
    await apiRequest({
      path: `${SHARED}/${id}/members/${memberId}`,
      method: "DELETE",
      accessToken,
    }),
  );
}

/** POST /shared-budgets/invites/{inviteId}/accept */
export async function acceptSharedInvite(
  accessToken: string,
  inviteId: string,
): Promise<ApiResult<SharedBudgetSummary>> {
  return withParsed(
    await apiRequest({ path: `${INVITES}/${inviteId}/accept`, method: "POST", accessToken }),
    parseSummary,
  );
}

/** POST /shared-budgets/invites/{inviteId}/decline */
export async function declineSharedInvite(
  accessToken: string,
  inviteId: string,
): Promise<ApiResult<null>> {
  return withoutData(
    await apiRequest({ path: `${INVITES}/${inviteId}/decline`, method: "POST", accessToken }),
  );
}

/* ── categories ────────────────────────────────────────────────────────── */

export type SharedCategoryInput = {
  readonly name: string;
  readonly monthlyLimit: number;
};

/** POST /shared-budgets/{id}/categories, or PATCH …/{categoryId} when one is given. */
export async function saveSharedCategory(
  accessToken: string,
  id: string,
  categoryId: string,
  input: SharedCategoryInput,
): Promise<ApiResult<SharedCategoryRecord>> {
  const path = categoryId
    ? `${SHARED}/${id}/categories/${categoryId}`
    : `${SHARED}/${id}/categories`;
  return withParsed(
    await apiRequest({
      path,
      method: categoryId ? "PATCH" : "POST",
      accessToken,
      body: { name: input.name, monthly_limit: input.monthlyLimit },
    }),
    parseCategory,
  );
}

/** DELETE /shared-budgets/{id}/categories/{categoryId}?date= */
export async function deleteSharedCategory(
  accessToken: string,
  today: string,
  id: string,
  categoryId: string,
): Promise<ApiResult<null>> {
  return withoutData(
    await apiRequest({
      path: withQuery(`${SHARED}/${id}/categories/${categoryId}`, { date: today }),
      method: "DELETE",
      accessToken,
    }),
  );
}

/* ── entries ───────────────────────────────────────────────────────────── */

export type SharedEntryInput = {
  readonly kind: SharedEntryKind;
  /** "" for a contribution. */
  readonly categoryId: string;
  readonly amount: number;
  readonly occurredOn: string;
  readonly note: string;
};

/** POST /shared-budgets/{id}/entries?date= */
export async function addSharedEntry(
  accessToken: string,
  today: string,
  id: string,
  input: SharedEntryInput,
): Promise<ApiResult<SharedEntryRecord>> {
  return withParsed(
    await apiRequest({
      path: withQuery(`${SHARED}/${id}/entries`, { date: today }),
      method: "POST",
      accessToken,
      body: {
        kind: input.kind,
        category_id: input.kind === "expense" ? input.categoryId : null,
        amount: input.amount,
        occurred_on: input.occurredOn,
        note: input.note,
      },
    }),
    parseEntry,
  );
}

/** DELETE /shared-budgets/{id}/entries/{entryId} */
export async function deleteSharedEntry(
  accessToken: string,
  id: string,
  entryId: string,
): Promise<ApiResult<null>> {
  return withoutData(
    await apiRequest({
      path: `${SHARED}/${id}/entries/${entryId}`,
      method: "DELETE",
      accessToken,
    }),
  );
}
