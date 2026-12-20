
import { AuditExportPopover } from "@/components/audit/export-popover";
import { AppScreen } from "@/components/shell/app-screen";
import { DateRangeField } from "@/components/ui/date-range-field";
import { FilterForm } from "@/components/ui/filter-form";
import { ScreenStack, TableScroll } from "@/components/ui/layout";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { Panel } from "@/components/ui/panel";
import { Avatar, EmptyState } from "@/components/ui/primitives";
import { StatRow } from "@/components/ui/stats";
import {
  FilterReset,
  FilterSelect,
  FilterSubmit,
  SearchInput,
  type FilterOption,
} from "@/components/ui/toolbar";
import { describeAction, moduleLabeller } from "@/lib/audit-labels";
import {
  AUDIT_MODULE_VALUES,
  AUDIT_PAGE_SIZES,
  AUDIT_SEVERITY_VALUES,
  AUDIT_STATUS_VALUES,
  NO_FILTER,
  auditRetentionBounds,
  getAuditLog,
  isActorId,
} from "@/lib/data/audit";
import { PAGE_META } from "@/lib/nav";
import {
  readIsoDate,
  readOption,
  readPage,
  readSize,
  readText,
} from "@/lib/search-params";
import { BG_TONE, cx } from "@/lib/tone";
import type { AuditOptions, AuditSeverity } from "@/types/access";
import type { Tone } from "@/types/ledger";
import type { Translate } from "@/lib/i18n/translate";
import { getT } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";
import { translateLabels } from "@/lib/i18n/translate";

export const generateMetadata = titled(PAGE_META.audit.title);

const BASE_PATH = "/audit";

/** Six filters, a reset and an export only fit one row if none of them is pinned. */
const SELECT_CLASS = "w-full min-w-[112px] flex-1";

/** Below `md` a row folds: who and when, then what, then the detail in full. */
const ROW_GRID =
  "flex flex-wrap items-center gap-x-3 gap-y-1.5 md:grid md:grid-cols-[150px_minmax(0,1fr)_170px_minmax(0,1.4fr)_120px] md:gap-3.5";
/** Lines a folded cell up with the name: the avatar, and the gap after it. */
const UNDER_NAME = "max-md:pl-[40px]";

/** The backend's three severities. */
const SEVERITY_TONE: Readonly<Record<AuditSeverity, Tone>> = {
  critical: "expense",
  warning: "warn",
  info: "muted",
};

/** Each dropdown's "off" entry, prepended to what the API offers. */
const ALL_ACTORS: FilterOption = { value: NO_FILTER, label: "All actors" };
const ALL_MODULES: FilterOption = { value: NO_FILTER, label: "All modules" };
const ALL_STATUSES: FilterOption = { value: NO_FILTER, label: "All outcomes" };
const ALL_SEVERITIES: FilterOption = { value: NO_FILTER, label: "All events" };

/** An actor's role rides along in the label, as it does in the artboard's rows. */
function actorOptions(
  t: Translate,
  options: AuditOptions,
): readonly FilterOption[] {
  return [
    { ...ALL_ACTORS, label: t(ALL_ACTORS.label) },
    ...options.actors.map((actor) => ({
      value: actor.value,
      label: actor.role ? `${actor.label} · ${actor.role}` : actor.label,
    })),
  ];
}

function withAll(
  t: Translate,
  all: FilterOption,
  options: readonly FilterOption[],
): readonly FilterOption[] {
  return translateLabels(t, [all, ...options]);
}

function labelOf(
  entries: readonly FilterOption[],
  value: string,
): string | false {
  if (!value) {
    return false;
  }
  return entries.find((entry) => entry.value === value)?.label ?? value;
}

/** The active filters in words, for the export popover's scope block. */
function describeScope(t: Translate, 
  query: string,
  actorId: string,
  moduleCode: string,
  status: string,
  severity: string,
  options: AuditOptions,
): string {
  const parts = [
    query && `“${query}”`,
    labelOf(options.actors, actorId),
    labelOf(translateLabels(t, options.modules), moduleCode),
    labelOf(translateLabels(t, options.statuses), status),
    labelOf(translateLabels(t, options.severities), severity),
  ].filter((part): part is string => Boolean(part));

  return parts.length > 0 ? parts.join(" · ") : t("None");
}

export default async function AuditPage(props: Readonly<PageProps<"/audit">>) {
  const t = await getT();
  const params = await props.searchParams;
  const query = readText(params, "q");
  const moduleCode = readOption(params, "module", AUDIT_MODULE_VALUES);
  const status = readOption(params, "status", AUDIT_STATUS_VALUES);
  const severity = readOption(params, "severity", AUDIT_SEVERITY_VALUES);
  const from = readIsoDate(params, "from");
  const to = readIsoDate(params, "to");

  // Actors are the one open set.
  const rawActor = readText(params, "actor");
  const actorId = isActorId(rawActor) ? rawActor : NO_FILTER;

  const { page, stats, options, overview, isEmpty, error } = await getAuditLog({
    query,
    actorId,
    module: moduleCode,
    status,
    severity,
    from,
    to,
    sort: "",
    page: readPage(params),
    size: readSize(params, AUDIT_PAGE_SIZES),
  });

  const { min, max } = auditRetentionBounds(overview);
  const labelModule = moduleLabeller(options.modules);

  return (
    <AppScreen
      page="audit"
      title={t(PAGE_META.audit.title)}
      subtitle={t(PAGE_META.audit.subtitle)}
    >
      <ScreenStack>
        <StatRow stats={stats} size="large" />

        <Panel>
          {/* The export control is not a filter, so it sits beside the form rather than inside it. */}
          <div className="panel-head relative flex flex-wrap items-center gap-2.5">
            <FilterForm
              action={BASE_PATH}
              className="filter-bar flex flex-1 flex-wrap items-center gap-2.5 max-sm:basis-full"
            >
              <SearchInput
                id="audit-search"
                name="q"
                label={t("Search the audit log")}
                placeholder={t("Search actor, action or detail")}
                defaultValue={query}
                className="filter-wide min-w-[170px] flex-[2]"
              />
              <DateRangeField
                // Remounting on a URL change is what resets a half-picked range.
                key={`${from}|${to}`}
                from={from}
                to={to}
                todayIso={max}
                min={min}
                max={max}
                label={t("Filter by date range")}
                className="min-w-[118px]"
              />
              <FilterSelect
                id="audit-filter-actor"
                name="actor"
                label={t("Actor")}
                options={actorOptions(t, options)}
                value={actorId}
                className={SELECT_CLASS}
              />
              <FilterSelect
                id="audit-filter-module"
                name="module"
                label={t("Module")}
                options={withAll(t, ALL_MODULES, options.modules)}
                value={moduleCode}
                className={SELECT_CLASS}
              />
              <FilterSelect
                id="audit-filter-status"
                name="status"
                label={t("Outcome")}
                options={withAll(t, ALL_STATUSES, options.statuses)}
                value={status}
                className={SELECT_CLASS}
              />
              <FilterSelect
                id="audit-filter-severity"
                name="severity"
                label={t("Severity")}
                options={withAll(t, ALL_SEVERITIES, options.severities)}
                value={severity}
                className={SELECT_CLASS}
              />
              <FilterSubmit />
              <FilterReset href={BASE_PATH} />
            </FilterForm>

            <AuditExportPopover
              key={`${from}|${to}`}
              params={params}
              from={from}
              to={to}
              todayIso={max}
              min={min}
              max={max}
              scopeSummary={describeScope(t, 
                query,
                actorId,
                moduleCode,
                status,
                severity,
                options,
              )}
              retentionDays={overview?.retentionDays ?? 0}
            />
          </div>

          <TableScroll minWidth={940}>
            {/* Nothing here sorts, so a folded table has no use for the heads. */}
            <div className={cx("column-head-access max-md:hidden", ROW_GRID)}>
              <span>{t("Timestamp")}</span>
              <span>{t("Actor")}</span>
              <span>{t("Action")}</span>
              <span>{t("Detail")}</span>
              <span>{t("IP address")}</span>
            </div>

            <ul>
              {page.items.map((event) => (
                <li
                  key={event.id}
                  className={cx("panel-row row-hover py-3", ROW_GRID)}
                >
                  <span className="text-muted text-note tabular-nums max-md:order-1">
                    {event.time}
                  </span>

                  <div className="flex min-w-0 items-center gap-2.5 max-md:flex-1">
                    <Avatar
                      name={event.actor}
                      size={30}
                      highlight={event.severity === "critical"}
                    />
                    <div className="min-w-0">
                      <p className="text-note truncate">{event.actor}</p>
                      <p className="text-meta text-muted truncate">
                        {event.role}
                      </p>
                    </div>
                  </div>

                  <div className={cx("flex items-center gap-2 max-md:order-2 max-md:basis-full", UNDER_NAME)}>
                    <span
                      aria-hidden="true"
                      className={cx(
                        "size-[7px] flex-none rounded-full",
                        BG_TONE[SEVERITY_TONE[event.severity]],
                      )}
                    />
                    <span className="text-note truncate">
                      {describeAction(t, event.action, event.status)}
                    </span>
                  </div>

                  <div className={cx("min-w-0 max-md:order-3 max-md:basis-full", UNDER_NAME)}>
                    <p className="text-note [overflow-wrap:anywhere] md:truncate">{event.detail}</p>
                    <p className="text-meta text-muted truncate">
                      {t(labelModule(event.module))}
                    </p>
                  </div>

                  <span className={cx("text-muted text-note tabular-nums max-md:order-4", UNDER_NAME)}>
                    {event.ip}
                  </span>
                </li>
              ))}
            </ul>
          </TableScroll>

          {isEmpty ? (
            <EmptyState
              message={error || t("No events match these filters.")}
              resetHref={BASE_PATH}
              resetLabel={error ? t("Try again") : t("Clear them")}
            />
          ) : null}

          <PaginationBar
            paged={page}
            basePath={BASE_PATH}
            params={params}
            unit="events"
            sizes={AUDIT_PAGE_SIZES}
            formId="audit"
          />
        </Panel>
      </ScreenStack>
    </AppScreen>
  );
}
