
import {
  AddRecurringButton,
  RecurringConfirmButton,
  RecurringEditButton,
  RecurringEditorProvider,
} from "@/components/recurring/recurring-editor";
import { AppScreen } from "@/components/shell/app-screen";
import { ScreenStack } from "@/components/ui/layout";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { Panel, PanelHeader, PanelNotice } from "@/components/ui/panel";
import { IconTile, Tag } from "@/components/ui/primitives";
import { StatRow } from "@/components/ui/stats";
import {
  RECURRING_PAGE_SIZES,
  getRecurringScreen,
  type RecurringRow,
} from "@/lib/data/recurring-list";
import { PAGE_META } from "@/lib/nav";
import { readPage, readSize } from "@/lib/search-params";
import { BG_TONE, TEXT_TONE, cx } from "@/lib/tone";
import { getT } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";

export const generateMetadata = titled(PAGE_META.recurring.title);

const BASE_PATH = "/recurring";

/**
 * The list folds on the panel's own width rather than the viewport's: narrow,
 * the item keeps the left and its amount sits over its actions on the right.
 */
const ROW_GRID =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 @2xl:grid-cols-[minmax(0,1fr)_96px_150px_110px_66px] @2xl:gap-3.5";

const WIDE_ONLY = "hidden @2xl:block";

export default async function RecurringPage(
  props: Readonly<PageProps<"/recurring">>,
) {
  const t = await getT();
  const params = await props.searchParams;
  const screen = await getRecurringScreen(
    readPage(params),
    readSize(params, RECURRING_PAGE_SIZES),
  );

  return (
    <AppScreen page="recurring" title={t(PAGE_META.recurring.title)} subtitle={screen.subtitle}>
      <RecurringEditorProvider
        wallets={screen.wallets}
        categories={screen.categories}
        today={screen.today}
        newDraft={screen.draft}
      >
        <ScreenStack>
          {screen.error ? (
            <PanelNotice tone="expense">{screen.error}</PanelNotice>
          ) : null}

          {screen.stats.length > 0 ? (
            <StatRow stats={screen.stats} size="regular" />
          ) : null}

          <Panel className="@container">
            <PanelHeader
              title={t("Scheduled")}
              subtitle={t("Manual items wait for you to confirm; automatic ones record themselves.")}
              action={<AddRecurringButton emptyNote={screen.emptyNote} />}
            />
            <div className={cx("column-head", ROW_GRID)}>
              <span>{t("Item")}</span>
              <span className={WIDE_ONLY}>{t("Frequency")}</span>
              <span className={WIDE_ONLY}>{t("Next due")}</span>
              <span className="text-right">{t("Amount")}</span>
              <span className="sr-only">{t("Actions")}</span>
            </div>

            {screen.page.total === 0 && !screen.error ? (
              <PanelNotice>{t("Nothing is scheduled yet.")}</PanelNotice>
            ) : null}

            <ul>
              {screen.page.items.map((item) => (
                <RecurringListRow key={item.id} item={item} />
              ))}
            </ul>

            <PaginationBar
              paged={screen.page}
              basePath={BASE_PATH}
              params={params}
              unit="items"
              sizes={RECURRING_PAGE_SIZES}
              formId="recurring"
            />
          </Panel>
        </ScreenStack>
      </RecurringEditorProvider>
    </AppScreen>
  );
}

function DueMark({
  item,
  className,
}: {
  readonly item: RecurringRow;
  readonly className?: string;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 font-medium whitespace-nowrap",
        TEXT_TONE[item.dueTone],
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cx("size-1.5 shrink-0 rounded-full", BG_TONE[item.dueTone])}
      />
      {item.dueLabel}
    </span>
  );
}

async function RecurringListRow({ item }: { readonly item: RecurringRow }) {
  const t = await getT();
  const isPaused = item.dueState === "paused";

  return (
    <li className={cx("panel-row-dense", ROW_GRID)}>
      <div className="row-span-2 flex min-w-0 items-center gap-3 @2xl:row-span-1">
        <IconTile name={item.icon} dense />
        <div className="min-w-0">
          <p className="flex items-center gap-2">
            <span className="text-row truncate">{item.name}</span>
            {item.isAutomatic ? <Tag variant="outline">{t("Auto")}</Tag> : null}
          </p>
          <p className="text-meta text-muted @2xl:truncate">
            {item.wallet}
            <span className="@2xl:hidden">
              {" · "}
              {item.frequency}
              {item.dueDate ? ` · ${item.dueDate}` : null}
            </span>
          </p>
          <DueMark item={item} className="text-meta mt-0.5 @2xl:hidden" />
        </div>
      </div>
      <span className={cx("text-muted text-note", WIDE_ONLY)}>
        {item.frequency}
      </span>
      <span className={WIDE_ONLY}>
        <DueMark item={item} className="text-note" />
        {item.dueDate ? (
          <span className="text-meta text-muted block pl-3">{item.dueDate}</span>
        ) : null}
      </span>
      <span className="flex flex-col items-end gap-0.5">
        <span
          className={cx(
            "text-row font-semibold tabular-nums",
            isPaused ? TEXT_TONE.muted : TEXT_TONE.text,
          )}
        >
          {item.amount}
        </span>
      </span>
      <span className="flex justify-end gap-1.5">
        {isPaused ? null : <RecurringConfirmButton row={item} />}
        <RecurringEditButton row={item} />
      </span>
    </li>
  );
}
