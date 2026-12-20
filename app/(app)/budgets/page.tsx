
import {
  AddBudgetCard,
  BudgetEditButton,
  BudgetEditorProvider,
} from "@/components/budgets/budget-editor";
import { AppScreen } from "@/components/shell/app-screen";
import { Icon } from "@/components/ui/icon";
import { CardGrid, ScreenStack } from "@/components/ui/layout";
import { InsetBlock, Panel, PanelNotice } from "@/components/ui/panel";
import { IconTile, ProgressTrack, Tag } from "@/components/ui/primitives";
import { RollingFigure } from "@/components/ui/rolling-figure";
import { ShareStrip } from "@/components/ui/share-strip";
import {
  getBudgetsScreen,
  type Allocation,
  type AttentionItem,
  type BudgetRow,
} from "@/lib/data/budgets";
import { PAGE_META } from "@/lib/nav";
import { BG_TONE, TEXT_TONE, cx, tintStyle } from "@/lib/tone";
import { titled } from "@/lib/i18n/metadata";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = titled(PAGE_META.budgets.title);

export default async function BudgetsPage() {
  const t = await getT();
  const screen = await getBudgetsScreen();

  return (
    <AppScreen page="budgets" title={t(PAGE_META.budgets.title)} subtitle={screen.subtitle}>
      <BudgetEditorProvider
        newDraft={screen.draft}
        categories={screen.categories}
      >
        <ScreenStack>
          {screen.error ? <PanelNotice>{screen.error}</PanelNotice> : null}

          {/* Two sections in one panel shell. */}
          <div className="animate-pop border-divider bg-divider grid gap-px overflow-hidden rounded-[var(--radius-panel)] border shadow-md [grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1.6fr))]">
            <section className="bg-surface panel-pad min-w-0">
              <h2 className="panel-kicker">{t("Allocated this cycle")}</h2>
              <p className="mt-2.5 flex flex-wrap items-baseline gap-x-3">
                <span className="text-[26px] font-semibold tracking-[-0.03em] sm:text-[30px]">
                  <RollingFigure value={screen.allocation.total} />
                </span>
                <span className="text-muted text-note">
                  {screen.allocation.categoryCount}
                </span>
                {/* The carry is named here because the share and the unspent
                    figure below both answer against the plan plus it. */}
                {screen.allocation.carriedNote ? (
                  <span className="text-muted text-note">
                    {screen.allocation.carriedNote}
                  </span>
                ) : null}
              </p>
              {screen.shares.length > 0 ? (
                <ShareStrip className="mt-4" items={screen.shares} />
              ) : null}

              <SpentBlock allocation={screen.allocation} />

              {/* What the totals above cannot honestly absorb, stated. */}
              {screen.allocation.uncountedNote ? (
                <p className="text-meta text-muted mt-2.5">
                  {screen.allocation.uncountedNote}
                </p>
              ) : null}
            </section>

            <section className="bg-surface panel-pad">
              <h2 className="panel-kicker">{t("Needs attention")}</h2>
              <AttentionList items={screen.attention} />
            </section>
          </div>

          <CardGrid minWidth={340}>
            {screen.rows.map((budget) => (
              <BudgetCard key={budget.id} budget={budget} />
            ))}
            <AddBudgetCard emptyNote={screen.emptyNote} />
          </CardGrid>
        </ScreenStack>
      </BudgetEditorProvider>
    </AppScreen>
  );
}

/**
 * Nothing over its threshold is a result, not a blank panel — and it is the
 * answer this panel exists to give, so it says it rather than showing nothing.
 */
async function AttentionList({
  items,
}: {
  readonly items: readonly AttentionItem[];
}) {
  const t = await getT();
  if (items.length === 0) {
    return (
      <p className="text-muted text-note mt-3 leading-snug">{t("Every budget is inside its own alert threshold.")}</p>
    );
  }

  return (
    <ul className="mt-3 flex flex-col gap-[11px]">
      {items.map((item) => (
        <li key={item.id} className="flex items-start gap-[9px]">
          <Icon
            name="warn"
            size={15}
            className={cx("mt-0.5", TEXT_TONE[item.tone])}
          />
          <p className="text-note leading-snug">
            {item.parts.map((part) =>
              part.strong ? (
                <strong key={part.text} className="font-semibold">
                  {part.text}
                </strong>
              ) : (
                <span key={part.text}>{part.text}</span>
              ),
            )}
          </p>
        </li>
      ))}
    </ul>
  );
}

/**
 * What has actually been spent, given its own block.
 *
 * It used to be an 11.5px muted footnote under the bar — the smallest text on
 * the panel, for the figure people open the screen to read. An `InsetBlock`
 * makes it a fact of its own rather than a caption on the one above it, and
 * the pace line is what turns "90%" into something to act on: 90% of the
 * allocation with 87% of the cycle gone is early, and says so.
 *
 * The figure itself stays `text-text`. Tinting spend green when it is on plan
 * would collide with `--income`, which in this app means money coming in.
 */
async function SpentBlock({ allocation }: { readonly allocation: Allocation }) {
  const t = await getT();
  return (
    <InsetBlock className="mt-4 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <h3 className="panel-kicker">{t("Spent so far")}</h3>
        <Tag variant={allocation.isOver ? "accent" : "neutral"}>
          {allocation.percentLabel}
        </Tag>
      </div>

      <p className="mt-1.5 text-[22px] font-semibold tracking-[-0.03em] tabular-nums sm:text-[24.5px]">
        <RollingFigure value={allocation.spent} />
      </p>

      <p className="text-meta mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className="text-muted">
          {allocation.remainingNote}
          {allocation.cycleNote ? ` · ${allocation.cycleNote}` : ""}
        </span>
        {allocation.paceNote ? (
          <span className={cx("font-semibold", TEXT_TONE[allocation.paceTone])}>
            {allocation.paceNote}
          </span>
        ) : null}
      </p>
    </InsetBlock>
  );
}

async function BudgetCard({ budget }: { readonly budget: BudgetRow }) {
  const t = await getT();
  return (
    <Panel
      className={cx(
        "panel-live panel-pad-x py-[19px]",
        // The track keeps its neutral and warning tones: some categories are as
        // sandy as a warning, and only the alert may say "near the limit".
        budget.color !== null && "panel-tinted",
        budget.isOver && "border-accent",
      )}
      style={budget.color === null ? undefined : tintStyle(budget.color)}
    >
      {/* On a phone the status drops under the name, so neither squeezes the other. */}
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 sm:flex">
        <IconTile name={budget.icon} tone={budget.tone} dense />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold">{budget.label}</h3>
          <p className="text-meta text-muted mt-px">{budget.meta}</p>
        </div>
        <Tag
          variant={budget.isOver ? "accent" : "neutral"}
          className="max-sm:order-last max-sm:col-start-2 max-sm:justify-self-start"
        >
          {budget.status}
        </Tag>
        <BudgetEditButton budget={budget} />
      </div>

      {/* The row states its threshold in words; the tick is where that lands. */}
      <ProgressTrack
        className="mt-3.5"
        width={budget.width}
        fillClass={BG_TONE[budget.tone]}
        marker={budget.thresholdWidth || undefined}
      />

      <p className="mt-2 flex justify-between text-note tabular-nums">
        <span>
          <span className={cx("font-semibold", TEXT_TONE[budget.tone])}>
            {budget.spent}
          </span>
          <span className="text-muted">{" "}{t("of {limit}", { limit: budget.limit })}</span>
        </span>
        <span className="text-muted">{budget.remaining}</span>
      </p>
    </Panel>
  );
}
