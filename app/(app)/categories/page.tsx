import Link from "next/link";

import {
  AddCategoryButton,
  CategoryEditorProvider,
  EditCategoryButton,
} from "@/components/categories/category-editor";
import { AppScreen } from "@/components/shell/app-screen";
import { ScreenStack } from "@/components/ui/layout";
import { Panel, PanelHeader, PanelNotice } from "@/components/ui/panel";
import { IconTile, Tag } from "@/components/ui/primitives";
import { StatRow } from "@/components/ui/stats";
import { CATEGORY_KIND_OPTIONS } from "@/lib/category-fields";
import {
  getCategoriesScreen,
  type CategoryRow,
} from "@/lib/data/category-list";
import { PAGE_META } from "@/lib/nav";
import { cx, paintClass, paintStyle } from "@/lib/tone";
import { getT } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";
import { translateLabels } from "@/lib/i18n/translate";

export const generateMetadata = titled(PAGE_META.categories.title);

/**
 * This screen manages the list and nothing else — no money figure appears on
 * it. What was spent per category is the dashboard's donut and the insights
 * ranking; what is left of a limit is the budgets screen. Printing any of that
 * again here would be a second copy of a number that already has an owner.
 */
const LIST_SUBTITLE =
  "Every transaction, budget and chart in the app is filed against this list.";

/** Where a category's limit is set, which is a screen of its own. */
const BUDGETS_PATH = "/budgets";

export default async function CategoriesPage() {
  const t = await getT();
  const { rows, stats, draft, error } = await getCategoriesScreen();

  return (
    <AppScreen
      page="categories"
      title={t(PAGE_META.categories.title)}
      subtitle={t(PAGE_META.categories.subtitle)}
    >
      <CategoryEditorProvider blank={draft} kinds={translateLabels(t, CATEGORY_KIND_OPTIONS)}>
        <ScreenStack>
          <StatRow stats={stats} size="large" />

          <Panel>
            <PanelHeader
              title={t("All categories")}
              subtitle={t(LIST_SUBTITLE)}
              action={
                <div className="flex flex-none items-center gap-2">
                  {/* The other half of the pair: a limit is set per category,
                      so the two screens link rather than merge. */}
                  <Link href={BUDGETS_PATH} className="btn btn-ghost text-note">{t("Budgets")}</Link>
                  <AddCategoryButton />
                </div>
              }
            />

            <CategoryList rows={rows} error={error} />
          </Panel>
        </ScreenStack>
      </CategoryEditorProvider>
    </AppScreen>
  );
}

/** An empty list is a real answer here; an unreachable API is not the same one. */
async function CategoryList({
  rows,
  error,
}: {
  readonly rows: readonly CategoryRow[];
  readonly error: string;
}) {
  const t = await getT();
  if (error) {
    return <PanelNotice tone="expense">{error}</PanelNotice>;
  }
  if (rows.length === 0) {
    return (
      <PanelNotice action={<AddCategoryButton />}>{t("This workspace has no categories yet. Add the first one to file a transaction against it.")}</PanelNotice>
    );
  }

  return (
    <ul>
      {rows.map((row) => (
        <CategoryListRow key={row.id} row={row} />
      ))}
    </ul>
  );
}

/**
 * One row of the list. Everything but the name, its origin and the pencil folds
 * into the meta line rather than scrolling sideways, so a phone loses nothing.
 */
function CategoryListRow({ row }: { readonly row: CategoryRow }) {
  return (
    <li className="panel-row flex items-center gap-3.5 last:border-b-0">
      <IconTile name={row.icon} dense />

      <div className="min-w-0 flex-1">
        <p className="text-row flex items-center gap-2 font-semibold">
          <span
            aria-hidden="true"
            className={cx(
              "glass-fill size-2.5 flex-none rounded-[3px]",
              paintClass(row.step),
            )}
            style={paintStyle(row.step)}
          />
          <span className="truncate">{row.name}</span>
        </p>
        <p className="text-meta text-muted mt-px">{row.meta}</p>
      </div>

      {/* Whether the name is one the app ships with or one somebody typed. */}
      <Tag className="flex-none">{row.origin}</Tag>

      <EditCategoryButton row={row} />
    </li>
  );
}
