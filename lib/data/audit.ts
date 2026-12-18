import {
  fetchAuditOptions,
  fetchAuditOverview,
  listAuditLogs,
} from "@/lib/api/audit";
import { requireAccessToken } from "@/lib/auth/session";
import { addDays, toIsoDate } from "@/lib/dates";
import { pagedFromTotal, type Paged } from "@/lib/pagination";
import {
  AUDIT_MODULES,
  AUDIT_SEVERITIES,
  AUDIT_STATUSES,
  type AuditEvent,
  type AuditOptions,
  type AuditOverview,
} from "@/types/access";
import type { MiniStat } from "@/types/ledger";
import type { Translate } from "@/lib/i18n/translate";
import { getT } from "@/lib/i18n/server";
import { plural } from "@/lib/i18n/plural";
import { errorText } from "@/lib/auth/form-state";

/** The audit log, live from `ledgerline-backend`. */

export const AUDIT_PAGE_SIZES = [10, 25, 50] as const;

/** Every dropdown's first entry: the filter switched off. */
export const NO_FILTER = "";

/** A retention window with no counters yet. */
const FALLBACK_RETENTION_DAYS = 365;

const EMPTY_OPTIONS: AuditOptions = {
  actors: [],
  modules: [],
  statuses: [],
  severities: [],
};

/** A UUID as the backend writes them. */
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isActorId(value: string): boolean {
  return UUID_PATTERN.test(value);
}

/** The three closed vocabularies, for `readOption` to validate a URL against. */
export const AUDIT_STATUS_VALUES = [NO_FILTER, ...AUDIT_STATUSES] as const;
export const AUDIT_SEVERITY_VALUES = [NO_FILTER, ...AUDIT_SEVERITIES] as const;
export const AUDIT_MODULE_VALUES = [NO_FILTER, ...AUDIT_MODULES] as const;

export type AuditFilters = {
  readonly query: string;
  readonly actorId: string;
  readonly module: string;
  readonly status: string;
  readonly severity: string;
  readonly from: string;
  readonly to: string;
  readonly sort: string;
  readonly page: number;
  readonly size: number;
};

export type AuditResult = {
  readonly page: Paged<AuditEvent>;
  readonly stats: readonly MiniStat[];
  readonly options: AuditOptions;
  readonly overview: AuditOverview | null;
  readonly isEmpty: boolean;
  /** An expected failure, ready to show; empty when everything answered. */
  readonly error: string;
};

/** The window the date picker may offer. */
export function auditRetentionBounds(overview: AuditOverview | null): {
  readonly min: string;
  readonly max: string;
} {
  const today = new Date();
  const days = overview?.retentionDays || FALLBACK_RETENTION_DAYS;
  return { min: toIsoDate(addDays(today, -days)), max: toIsoDate(today) };
}

/** "1 address" / "3 addresses" — the note under the failed sign-ins card. */
function addressNote(t: Translate, count: number): string {
  return t("From {addresses}", {
    addresses: plural(t, count, "address", "addresses"),
  });
}

function auditStats(t: Translate, overview: AuditOverview | null): readonly MiniStat[] {
  if (!overview) {
    return [];
  }

  return [
    {
      id: "events",
      label: t("Events, {windowDays} days", { windowDays: overview.windowDays }),
      value: String(overview.events),
      tone: "text",
      note: t("Across {modules} modules", { modules: overview.modules }),
    },
    {
      id: "sensitive",
      label: t("Sensitive"),
      value: String(overview.sensitive),
      tone: "warn",
      note: t("Permission, export, delete"),
    },
    {
      id: "failed",
      label: t("Failed sign-ins"),
      value: String(overview.failedSignIns),
      tone: "expense",
      note: addressNote(t, overview.failedSignInAddresses),
    },
    {
      id: "retention",
      label: t("Retention"),
      value: plural(t, overview.retentionDays, "day"),
      tone: "text",
      note: t("Then archived to cold storage"),
    },
  ];
}

export async function getAuditLog(
  filters: AuditFilters,
): Promise<AuditResult> {
  const t = await getT();
  const accessToken = await requireAccessToken();

  const [listed, overviewResult, optionsResult] = await Promise.all([
    listAuditLogs(accessToken, {
      search: filters.query,
      userId: filters.actorId,
      status: filters.status,
      severity: filters.severity,
      module: filters.module,
      from: filters.from,
      to: filters.to,
      sort: filters.sort,
      page: filters.page,
      perPage: filters.size,
    }),
    fetchAuditOverview(accessToken),
    fetchAuditOptions(accessToken),
  ]);

  const overview = overviewResult.ok ? overviewResult.data : null;
  const options = optionsResult.ok ? optionsResult.data : EMPTY_OPTIONS;

  if (!listed.ok) {
    return {
      page: pagedFromTotal<AuditEvent>([], 1, filters.size, 0),
      stats: auditStats(t, overview),
      options,
      overview,
      isEmpty: true,
      error: errorText(t, listed.error),
    };
  }

  return {
    page: pagedFromTotal(
      listed.data.items,
      filters.page,
      filters.size,
      listed.data.total,
    ),
    stats: auditStats(t, overview),
    options,
    overview,
    isEmpty: listed.data.items.length === 0,
    error: "",
  };
}
