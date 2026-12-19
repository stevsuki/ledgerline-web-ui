
import { ComparisonChart } from "@/components/insights/comparison-chart";
import { AppScreen } from "@/components/shell/app-screen";
import { Icon } from "@/components/ui/icon";
import { ScreenStack, SplitGrid } from "@/components/ui/layout";
import { Panel, PanelHeader, PanelNotice } from "@/components/ui/panel";
import { getInsightsScreen } from "@/lib/data/insights";
import { PAGE_META } from "@/lib/nav";
import { TEXT_TONE, cx, paintClass, paintStyle } from "@/lib/tone";
import type { CategoryRank, Insight } from "@/types/ledger";
import { getT } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";

export const generateMetadata = titled(PAGE_META.insights.title);

const EXPORT_PATH = "/insights/export";

/**
 * The columns follow the count — up to four cards, and fewer on a thin ledger —
 * so every row is full and ends on the same edge as the panels under it.
 */
const COLUMNS_BY_COUNT: Readonly<Record<number, string>> = {
  2: "sm:grid-cols-2",
  3: "lg:grid-cols-3",
  4: "sm:grid-cols-2 xl:grid-cols-4",
};
/** The cards' `gap-3.5`, so the gutters of both rows line up. */
const GRID_GAP = 14;

export default async function InsightsPage() {
  const t = await getT();
  const screen = await getInsightsScreen();

  return (
    <AppScreen page="insights" title={t(PAGE_META.insights.title)} subtitle={screen.subtitle}>
      <ScreenStack>
        {screen.error ? (
          <PanelNotice tone="expense">{screen.error}</PanelNotice>
        ) : null}

        {!screen.error && !screen.hasSpending ? (
          <Panel>
            <PanelNotice>{t("Insights compare one month of spending with another, so they appear once there is a month of expenses on record.")}</PanelNotice>
          </Panel>
        ) : null}

        {screen.insights.length > 0 ? (
          <div
            className={cx(
              "stagger grid gap-3.5",
              COLUMNS_BY_COUNT[screen.insights.length],
            )}
          >
            {screen.insights.map((insight) => (
              <InsightCard key={insight.id} insight={insight} />
            ))}
          </div>
        ) : null}

        {screen.hasSpending ? (
          <SplitGrid gap={GRID_GAP} align="stretch">
            <Panel className="flex flex-col">
              <PanelHeader
                title={t("Category by month")}
                subtitle={screen.comparisonNote}
              />
              <ComparisonChart
                columns={screen.comparison}
                ticks={screen.comparisonTicks}
                legend={screen.legend}
              />
            </Panel>

            <RankingPanel note={screen.rankingNote} ranking={screen.ranking} />
          </SplitGrid>
        ) : null}
      </ScreenStack>
    </AppScreen>
  );
}

/** Its three lines sit on the row's own tracks, so a long title in one card moves them all. */
function InsightCard({ insight }: { readonly insight: Insight }) {
  return (
    <Panel className="panel-live panel-pad row-span-3 grid grid-rows-subgrid gap-y-2">
      <p className={cx("flex items-center gap-2", TEXT_TONE[insight.tone])}>
        <Icon name={insight.icon} size={15} />
        <span className="text-kicker font-semibold tracking-[0.12em] uppercase">
          {insight.kicker}
        </span>
      </p>
      <h2 className="text-lg leading-tight font-semibold tracking-[-0.02em]">
        {insight.title}
      </h2>
      <p className="text-muted text-note">{insight.body}</p>
    </Panel>
  );
}

async function RankingPanel({
  note,
  ranking,
}: {
  readonly note: string;
  readonly ranking: readonly CategoryRank[];
}) {
  const t = await getT();
  return (
    <Panel className="flex flex-col">
      <PanelHeader title={t("Top categories")} subtitle={note} />
      {ranking.length === 0 ? (
        <PanelNotice>{t("Nothing was spent in the last complete month.")}</PanelNotice>
      ) : null}
      <ol className="stagger -mb-px">
        {ranking.map((entry) => (
          <li key={entry.label} className="panel-row-dense">
            <div className="flex items-center gap-3">
              <span className="text-muted w-[18px] flex-none text-[13px] font-semibold">
                {entry.rank}
              </span>
              <span className="text-row min-w-0 flex-1 truncate">{entry.label}</span>
              <span
                className={cx("text-note flex-none font-semibold", TEXT_TONE[entry.deltaTone])}
              >
                {entry.delta}
              </span>
              <span className="flex-none text-right text-[13px] tabular-nums sm:w-[104px]">
                {entry.value}
              </span>
            </div>
            <div className="track mt-2 ml-[30px] h-1.5">
              <div
                className={cx(
                  "track-fill glass-fill animate-grow-x",
                  paintClass(entry.color),
                )}
                style={{ ...paintStyle(entry.color), width: entry.width }}
              />
            </div>
          </li>
        ))}
      </ol>
      <div className="panel-foot mt-auto">
        <a className="btn btn-secondary btn-block" href={EXPORT_PATH} download>
          <Icon name="download" size={15} />{t("Export analysis (CSV)")}</a>
      </div>
    </Panel>
  );
}
