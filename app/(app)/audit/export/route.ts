import { canReadMenu } from "@/lib/access/menus";
import { streamAuditExport } from "@/lib/api/audit";
import { toFileResponse } from "@/lib/api/file-response";
import { getProfile, readAccessToken } from "@/lib/auth/session";
import {
  AUDIT_MODULE_VALUES,
  AUDIT_SEVERITY_VALUES,
  AUDIT_STATUS_VALUES,
  NO_FILTER,
  isActorId,
} from "@/lib/data/audit";
import {
  readIsoDate,
  readOption,
  readText,
  type RawSearchParams,
} from "@/lib/search-params";

/** The audit log as a file. The CSV itself is the backend's. */

/** The menu code the backend gates this screen behind (migration 000008). */
const AUDIT_MENU = "audit";

function forbidden(): Response {
  // No redirect: a download is not a navigation.
  return new Response("Not authorised", { status: 403 });
}

export async function GET(request: Request): Promise<Response> {
  const [profile, accessToken] = await Promise.all([
    getProfile(),
    readAccessToken(),
  ]);

  if (!profile || !accessToken || !canReadMenu(profile.menus, AUDIT_MENU)) {
    return forbidden();
  }

  const { searchParams } = new URL(request.url);
  const params: RawSearchParams = Object.fromEntries(searchParams);
  const actor = readText(params, "actor");

  const upstream = await streamAuditExport(accessToken, {
    search: readText(params, "q"),
    userId: isActorId(actor) ? actor : NO_FILTER,
    status: readOption(params, "status", AUDIT_STATUS_VALUES),
    severity: readOption(params, "severity", AUDIT_SEVERITY_VALUES),
    module: readOption(params, "module", AUDIT_MODULE_VALUES),
    from: readIsoDate(params, "from"),
    to: readIsoDate(params, "to"),
  });

  return toFileResponse(upstream, {
    service: "audit",
    contentType: "text/csv; charset=utf-8",
    filename: "audit-log.csv",
  });
}
