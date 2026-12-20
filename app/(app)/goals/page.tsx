
import {
  AddGoalCard,
  GoalCardActions,
  GoalEditorProvider,
} from "@/components/goals/goal-editor";
import { AppScreen } from "@/components/shell/app-screen";
import { Icon } from "@/components/ui/icon";
import { CardGrid, ScreenStack } from "@/components/ui/layout";
import { Panel, PanelNotice } from "@/components/ui/panel";
import { ProgressRing } from "@/components/ui/progress-ring";
import { RollingFigure } from "@/components/ui/rolling-figure";
import { StatRow } from "@/components/ui/stats";
import {
  getGoalsScreen,
  type GoalCard,
  type SavingsStreakPanel,
} from "@/lib/data/goals";
import type { SavingsMonthState } from "@/lib/goal-fields";
import { PAGE_META } from "@/lib/nav";
import { TEXT_TONE, cx } from "@/lib/tone";
import { titled } from "@/lib/i18n/metadata";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = titled(PAGE_META.goals.title);

export default async function GoalsPage() {
  const t = await getT();
  const screen = await getGoalsScreen();

  return (
    <AppScreen page="goals" title={t(PAGE_META.goals.title)} subtitle={screen.subtitle}>
      <GoalEditorProvider
        wallets={screen.wallets}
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

          <CardGrid minWidth={316}>
            {screen.cards.map((card) => (
              <GoalCardPanel key={card.id} card={card} />
            ))}
            <AddGoalCard />
          </CardGrid>

          {screen.streak ? <StreakPanel streak={screen.streak} /> : null}
        </ScreenStack>
      </GoalEditorProvider>
    </AppScreen>
  );
}

async function GoalCardPanel({ card }: { readonly card: GoalCard }) {
  const t = await getT();
  return (
    <Panel className="panel-live panel-tinted flex flex-col p-5 [--tint:var(--hue)]">
      <div className="flex items-center gap-3">
        <span className="icon-tile-hue grid size-[34px] flex-none place-items-center rounded-[var(--radius-tile)]">
          <Icon name={card.icon} size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[14.5px] font-semibold">{card.name}</h2>
          <p className="text-meta text-muted mt-px sm:truncate">
            {card.deadline}
            {card.wallet ? ` · ${card.wallet}` : null}
          </p>
        </div>
        <ProgressRing
          percent={card.percent}
          strokeClass={card.isAchieved ? "stroke-income" : "stroke-accent"}
        />
      </div>

      <p className="mt-5 flex flex-wrap items-baseline gap-x-2">
        <span className="text-[25px] font-semibold tracking-[-0.03em] tabular-nums">
          <RollingFigure value={card.saved} />
        </span>
        <span className="text-muted text-note">{t("of {target}", { target: card.target })}</span>
      </p>

      <p className="border-divider text-meta text-muted mt-3.5 flex flex-wrap justify-between gap-x-3 border-t pt-3">
        <span>{card.pace}</span>
        <span className={TEXT_TONE[card.etaTone]}>{card.eta}</span>
      </p>
      {card.needed ? (
        <p className="text-meta text-muted mt-0.5">{card.needed}</p>
      ) : null}

      <GoalCardActions card={card} />
    </Panel>
  );
}

const MONTH_CLASS: Readonly<Record<SavingsMonthState, string>> = {
  kept: "accent-glass",
  missed:
    "text-muted border-transparent bg-[color-mix(in_srgb,var(--color-text)_10%,transparent)]",
  no_income:
    "text-muted border-transparent bg-[color-mix(in_srgb,var(--color-text)_5%,transparent)]",
  in_progress: "text-muted border-dashed border-divider",
};

async function StreakPanel({ streak }: { readonly streak: SavingsStreakPanel }) {
  const t = await getT();
  return (
    <Panel className="border-accent/45 panel-pad">
      <p className="text-accent flex items-center gap-[9px]">
        <Icon name="flame" size={17} />
        <span className="text-[13px] font-semibold tracking-[0.08em] uppercase">{t("Savings streak")}</span>
      </p>
      <p className="mt-3 text-[44px] leading-none font-semibold tracking-[-0.04em]">
        <RollingFigure value={streak.headline} />
      </p>
      <p className="text-muted text-note mt-1">{streak.body}</p>
      <ol className="cascade mt-4.5 flex gap-1">
        {streak.months.map((month) => (
          <li
            key={month.id}
            title={month.title}
            className={cx(
              "flex h-[38px] flex-1 items-end justify-center rounded-lg border pb-[3px] text-[9px] font-semibold",
              MONTH_CLASS[month.state],
            )}
          >
            <span aria-hidden="true">{month.label}</span>
            <span className="sr-only">{month.title}</span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
