import type { IconKey } from "@/lib/icon-choice";
import {
  MAX_PER_PAGE,
  fetchRole,
  listRoles,
  listUsers,
} from "@/lib/api/access";
import { permissionModules, type PermissionModule } from "@/lib/access/menus";
import { getProfile, requireAccessToken } from "@/lib/auth/session";
import { formatTimestamp } from "@/lib/format";
import { paginate, pagedFromTotal, type Paged } from "@/lib/pagination";
import {
  type AccountStatus,
  type MenuNode,
  type PermissionAction,
  type RoleRecord,
  type UserRecord,
} from "@/types/access";
import type { MiniStat } from "@/types/ledger";
import type { Translate } from "@/lib/i18n/translate";
import { getT } from "@/lib/i18n/server";
import { errorText } from "@/lib/auth/form-state";

/** The access screens, served from `ledgerline-backend`. */

export const ACCESS_PAGE_SIZES = [10, 25, 50] as const;

export const ALL_ROLES = "All roles";
export const ALL_STATUSES = "All statuses";

export const USER_STATUS_OPTIONS = [
  ALL_STATUSES,
  "Enabled",
  "Disabled",
  "Invited",
] as const;

/* ── sorting ───────────────────────────────────────────────────────────── */

/** The columns the backend will sort by — `dto.userSort` and `dto.roleSort`. */
export const USER_SORT_COLUMNS = [
  "full_name",
  "email",
  "role",
  "created_at",
  "updated_at",
] as const;

export const ROLE_SORT_COLUMNS = [
  "name",
  "user_count",
  "is_system",
  "created_at",
  "updated_at",
] as const;

/* ── rows, as the tables render them ───────────────────────────────────── */

export type UserRow = {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: string;
  readonly roleId: string;
  readonly updated: string;
  readonly status: AccountStatus;
};

export type RoleRow = {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly members: number;
  readonly updated: string;
  readonly isSystem: boolean;
  readonly icon: IconKey;
};

/* There is no permission count on the row. */

function toUserRow(record: UserRecord): UserRow {
  return {
    id: record.id,
    name: record.fullName,
    email: record.email,
    role: record.roleName,
    roleId: record.roleId,
    updated: formatTimestamp(record.updatedAt),
    status: record.status,
  };
}

function toRoleRow(record: RoleRecord): RoleRow {
  return {
    id: record.id,
    name: record.name,
    description: record.description,
    members: record.userCount,
    updated: formatTimestamp(record.updatedAt),
    isSystem: record.isSystem,
    icon: record.icon,
  };
}

/* ── users ─────────────────────────────────────────────────────────────── */

export type UserFilters = {
  readonly query: string;
  readonly role: string;
  readonly status: string;
  readonly sort: string;
  readonly page: number;
  readonly size: number;
};

export type UsersResult = {
  readonly page: Paged<UserRow>;
  readonly stats: readonly MiniStat[];
  readonly isEmpty: boolean;
  /** What went wrong, when the API could not answer at all. */
  readonly error: string;
};

function userStats(t: Translate, rows: readonly UserRow[], total: number): readonly MiniStat[] {
  const countOf = (status: AccountStatus): string =>
    String(rows.filter((row) => row.status === status).length);
  const roles = new Set(rows.map((row) => row.role)).size;

  return [
    { id: "total", label: t("Total users"), value: String(total), tone: "text", note: t("Across {roles} role(s)", { roles }) },
    { id: "enabled", label: t("Enabled"), value: countOf("Enabled"), tone: "income", note: t("Can sign in today") },
    { id: "invited", label: t("Invited"), value: countOf("Invited"), tone: "warn", note: t("Awaiting first sign-in") },
    { id: "disabled", label: t("Disabled"), value: countOf("Disabled"), tone: "muted", note: t("Access revoked") },
  ];
}

const EMPTY_PAGE_SIZE = 10;

function emptyUsers(t: Translate, error: string, size: number): UsersResult {
  return {
    page: paginate<UserRow>([], 1, size || EMPTY_PAGE_SIZE),
    stats: userStats(t, [], 0),
    isEmpty: true,
    error,
  };
}

export async function getUsers(filters: UserFilters): Promise<UsersResult> {
  const t = await getT();
  const accessToken = await requireAccessToken();
  const listed = await listUsers(accessToken, {
    search: filters.query,
    sort: filters.sort,
    page: 1,
    perPage: MAX_PER_PAGE,
  });

  if (!listed.ok) {
    return emptyUsers(t, errorText(t, listed.error), filters.size);
  }

  const rows = listed.data.items.map(toUserRow);
  const matches = rows.filter(
    (row) =>
      (filters.role === ALL_ROLES || row.role === filters.role) &&
      (filters.status === ALL_STATUSES || row.status === filters.status),
  );

  return {
    page: paginate(matches, filters.page, filters.size),
    stats: userStats(t, rows, listed.data.total),
    isEmpty: matches.length === 0,
    error: "",
  };
}

/* ── roles ─────────────────────────────────────────────────────────────── */

export type RoleFilters = {
  readonly query: string;
  readonly sort: string;
  readonly page: number;
  readonly size: number;
};

export type RolesResult = {
  readonly page: Paged<RoleRow>;
  readonly isEmpty: boolean;
  readonly error: string;
};

export async function getRoles(filters: RoleFilters): Promise<RolesResult> {
  const t = await getT();
  const accessToken = await requireAccessToken();
  const listed = await listRoles(accessToken, {
    search: filters.query,
    sort: filters.sort,
    page: filters.page,
    perPage: filters.size,
  });

  if (!listed.ok) {
    return {
      page: paginate<RoleRow>([], 1, filters.size),
      isEmpty: true,
      error: errorText(t, listed.error),
    };
  }

  const rows = listed.data.items.map(toRoleRow);
  return {
    page: pagedFromTotal(rows, filters.page, filters.size, listed.data.total),
    isEmpty: rows.length === 0,
    error: "",
  };
}

export async function getRole(id: string): Promise<RoleRecord | null> {
  const accessToken = await requireAccessToken();
  const result = await fetchRole(accessToken, id);
  return result.ok ? result.data : null;
}

/* ── the permission matrix ─────────────────────────────────────────────── */

/** The rows of the role editor, and the grants one role already holds. */
export type GrantMap = Readonly<
  Record<string, Readonly<Partial<Record<PermissionAction, boolean>>>>
>;

export function toGrantMap(record: RoleRecord): GrantMap {
  const grants: Record<string, Partial<Record<PermissionAction, boolean>>> = {};
  for (const permission of record.permissions) {
    grants[permission.menuId] = {
      read: permission.read,
      create: permission.create,
      update: permission.update,
      delete: permission.delete,
      approval: permission.approval,
    };
  }
  return grants;
}

async function profileMenus(): Promise<readonly MenuNode[]> {
  return (await getProfile())?.menus ?? [];
}

export async function getPermissionModules(): Promise<
  readonly PermissionModule[]
> {
  return permissionModules(await profileMenus());
}

/* ── what a role grants, for the user editor ───────────────────────────── */

export type RoleOption = {
  readonly id: string;
  readonly name: string;
  readonly description: string;
};

/** The roles a user can be given. The artboard's sheet lists the menus the chosen role grants. */
export async function getRoleOptions(): Promise<readonly RoleOption[]> {
  const accessToken = await requireAccessToken();
  const listed = await listRoles(accessToken, { perPage: MAX_PER_PAGE });

  if (!listed.ok) {
    return [];
  }

  return listed.data.items.map((record) => ({
    id: record.id,
    name: record.name,
    description: record.description,
  }));
}
