import { canReadMenu } from "@/lib/access/menus";
import { getProfile } from "@/lib/auth/session";
import { getInsightsExport } from "@/lib/data/insights";

/** Six months of spending by category, as a file. */

const INSIGHTS_MENU = "insights";
const CSV_HEADERS = {
  "Content-Type": "text/csv; charset=utf-8",
  "Content-Disposition": 'attachment; filename="spending-by-category.csv"',
};

/** RFC 4180: a field holding a comma, a quote or a newline is quoted, quotes doubled. */
function csvField(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export async function GET(): Promise<Response> {
  const profile = await getProfile();
  if (!profile || !canReadMenu(profile.menus, INSIGHTS_MENU)) {
    // No redirect: a download is not a navigation.
    return new Response("Not authorised", { status: 403 });
  }

  const exported = await getInsightsExport();
  if (!exported.ok) {
    return new Response("Cannot reach the insights service.", { status: 502 });
  }

  const body = exported.rows.map((row) => row.map(csvField).join(",")).join("\r\n");
  return new Response(`${body}\r\n`, { headers: CSV_HEADERS });
}
