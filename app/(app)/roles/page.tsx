import Link from "next/link";

import { RemoveRoleButton } from "@/components/roles/remove-role-button";
import { AppScreen } from "@/components/shell/app-screen";
import { FilterForm } from "@/components/ui/filter-form";
import { Icon } from "@/components/ui/icon";
import { ScreenStack, TableScroll } from "@/components/ui/layout";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { Panel, PanelNotice } from "@/components/ui/panel";
import { IconTile, Tag } from "@/components/ui/primitives";
import { SortHeader } from "@/components/ui/sort-header";
import { FilterSubmit, SearchInput } from "@/components/ui/toolbar";
import { ACCESS_PAGE_SIZES, ROLE_SORT_COLUMNS, getRoles } from "@/lib/data/access";
import { PAGE_META } from "@/lib/nav";
import { readPage, readSize, readSort, readText } from "@/lib/search-params";
import { cx } from "@/lib/tone";
import { getT } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";

export const generateMetadata = titled(PAGE_META.roles.title);

const BASE_PATH = "/roles";
const BUILT_IN_LOCK_NOTE = "Built-in roles cannot be deleted";
/** Below `md` a row folds: the name and its actions, then the rest under the name. */
const ROW_GRID =
  "flex flex-wrap items-center gap-x-3 gap-y-1.5 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_130px_150px_110px_72px] md:gap-3.5";
/** Lines a folded cell up with the name: the icon tile, and the gap after it. */
const UNDER_NAME = "max-md:ml-[44px]";

export default async function RolesPage(props: Readonly<PageProps<"/roles">>) {
  const t = await getT();
  const params = await props.searchParams;
  const query = readText(params, "q");
  const sort = readSort(params, ROLE_SORT_COLUMNS);

  const { page, isEmpty, error } = await getRoles({
    query,
    sort,
    page: readPage(params),
    size: readSize(params, ACCESS_PAGE_SIZES),
  });

  return (
    <AppScreen
      page="roles"
      title={t(PAGE_META.roles.title)}
      subtitle={t(PAGE_META.roles.subtitle)}
    >
      <ScreenStack>
        <Panel>
          <FilterForm
            action={BASE_PATH}
            className="panel-head flex flex-wrap items-center gap-3"
          >
            <SearchInput
              id="role-search"
              name="q"
              label={t("Search roles")}
              placeholder={t("Search role")}
              defaultValue={query}
              className="min-w-[180px] flex-1"
            />
            <FilterSubmit />
            <Link href="/roles/new" className="btn btn-primary h-[38px]">
              <Icon name="plus" size={15} />{t("Add new role")}</Link>
          </FilterForm>

          <TableScroll minWidth={900}>
            <div className={cx("column-head-access", ROW_GRID)}>
              <SortHeader
                column="name"
                label={t("Role name")}
                sort={sort}
                basePath={BASE_PATH}
                params={params}
              />
              <span className="max-md:hidden">{t("Description")}</span>
              <SortHeader
                column="user_count"
                label={t("Members")}
                sort={sort}
                basePath={BASE_PATH}
                params={params}
              />
              <SortHeader
                column="updated_at"
                label={t("Last updated")}
                sort={sort}
                basePath={BASE_PATH}
                params={params}
              />
              <SortHeader
                column="is_system"
                label={t("Type")}
                sort={sort}
                basePath={BASE_PATH}
                params={params}
              />
              <span className="text-right max-md:hidden">{t("Action")}</span>
            </div>

            <ul>
              {page.items.map((role) => (
                <li
                  key={role.id}
                  className={cx("panel-row row-hover", ROW_GRID)}
                >
                  <div className="flex min-w-0 items-center gap-3 max-md:flex-1">
                    <IconTile name={role.icon} tone="accent" dense />
                    <p className="text-row min-w-0 truncate">{role.name}</p>
                  </div>
                  <span className={cx("text-note text-muted max-md:order-2 max-md:basis-full md:truncate", UNDER_NAME)}>
                    {role.description}
                  </span>
                  <span className={cx("text-muted flex items-center gap-1.5 text-note tabular-nums max-md:order-3", UNDER_NAME)}>
                    <Icon name="users" size={14} />
                    {role.members}
                  </span>
                  <span className="text-note text-muted tabular-nums max-md:order-5">
                    {role.updated}
                  </span>
                  <span className="max-md:order-4">
                    <Tag variant={role.isSystem ? "accent" : "neutral"}>
                      {role.isSystem ? t("Built-in") : t("Custom")}
                    </Tag>
                  </span>
                  <div className="flex justify-end gap-1.5 max-md:order-1">
                    <Link
                      href={`/roles/${role.id}`}
                      className="btn btn-icon btn-row"
                      aria-label={t("Edit {name}", { name: role.name })}
                      title={t("Edit")}
                    >
                      <Icon name="pencil" size={14} />
                    </Link>
                    {/* A built-in role is what every account falls back to; the backend refuses to delete one. */}
                    {role.isSystem ? (
                      <LockedRemoveButton name={role.name} />
                    ) : (
                      <RemoveRoleButton id={role.id} name={role.name} />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </TableScroll>

          {error ? <PanelNotice tone="expense">{error}</PanelNotice> : null}

          {isEmpty && !error ? (
            <PanelNotice>{t("No roles match this search.")}</PanelNotice>
          ) : null}

          <PaginationBar
            paged={page}
            basePath={BASE_PATH}
            params={params}
            unit="roles"
            sizes={ACCESS_PAGE_SIZES}
            formId="roles"
          />
        </Panel>
      </ScreenStack>
    </AppScreen>
  );
}

/**
 * Where a built-in role's remove button would be: the same square, disabled,
 * so the Edit buttons above and below stay in one column and the reason is a
 * tooltip away rather than a gap.
 */
async function LockedRemoveButton({ name }: { readonly name: string }) {
  const t = await getT();
  return (
    <button
      type="button"
      className="btn btn-icon btn-row btn-remove"
      disabled
      title={t(BUILT_IN_LOCK_NOTE)}
      aria-label={`${name}: ${t(BUILT_IN_LOCK_NOTE)}`}
    >
      <Icon name="x" size={14} />
    </button>
  );
}
