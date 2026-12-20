import Link from "next/link";

import {
  AddCategoryButton,
  BudgetSettingsButton,
  EditCategoryButton,
  InviteMemberButton,
  InviteResponse,
  NewSharedBudgetButton,
  NewSharedBudgetForm,
  RecordEntryButton,
  RemoveEntryButton,
  RemoveMemberButton,
} from "@/components/shared/shared-editor";
import { AppScreen } from "@/components/shell/app-screen";
import { Icon } from "@/components/ui/icon";
import { ScreenStack, SplitGrid } from "@/components/ui/layout";
import { Panel, PanelHeader, PanelNotice, SectionPanel } from "@/components/ui/panel";
import {
  Avatar,
  IconTile,
  LegendItem,
  LegendList,
  MeterRow,
  StackedBar,
  Tag,
} from "@/components/ui/primitives";
import { StatRow } from "@/components/ui/stats";
import {
  getSharedScreen,
  type BudgetTab,
  type InviteCard,
  type MonthNav,
  type SharedBudgetView,
  type SharedEntryRow,
} from "@/lib/data/shared";
import { PAGE_META } from "@/lib/nav";
import { readText } from "@/lib/search-params";
import { SHARED_BUDGET_PARAM, SHARED_MONTH_PARAM } from "@/lib/shared-fields";
import { BG_TONE, cx } from "@/lib/tone";
import { titled } from "@/lib/i18n/metadata";
import type { Translate } from "@/lib/i18n/translate";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = titled(PAGE_META.shared.title);

export default async function SharedPage(props: Readonly<PageProps<"/shared">>) {
  const t = await getT();
  const params = await props.searchParams;
  const screen = await getSharedScreen(
    readText(params, SHARED_BUDGET_PARAM),
    readText(params, SHARED_MONTH_PARAM),
  );

  return (
    <AppScreen page="shared" title={t(PAGE_META.shared.title)} subtitle={t(PAGE_META.shared.subtitle)}>
      <ScreenStack>
        {screen.error ? (
          <Panel>
            <PanelNotice tone="expense">{screen.error}</PanelNotice>
          </Panel>
        ) : null}

        {screen.invites.length > 0 ? <InvitesPanel invites={screen.invites} /> : null}

        {screen.budget ? (
          <BudgetScreen budget={screen.budget} tabs={screen.tabs} today={screen.today} />
        ) : null}

        {screen.budget || screen.error ? null : <EmptyScreen />}
      </ScreenStack>
    </AppScreen>
  );
}

/* ── around the budget ─────────────────────────────────────────────────── */

async function InvitesPanel({ invites }: { readonly invites: readonly InviteCard[] }) {
  const t = await getT();
  return (
    <Panel className="border-accent/45">
      <PanelHeader
        title={t("Invitations")}
        subtitle={t("Somebody wants to keep a budget with you.")}
      />
      <ul>
        {invites.map((invite) => (
          <li key={invite.id} className="panel-row row-hover flex flex-wrap items-center gap-3 last:border-b-0">
            <Avatar name={invite.title} size={34} highlight />
            <div className="min-w-0 flex-1">
              <p className="text-row truncate">{invite.title}</p>
              <p className="text-meta text-muted mt-px sm:truncate">{invite.meta}</p>
            </div>
            <InviteResponse inviteId={invite.id} budgetName={invite.title} />
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** Several budgets read as one segmented switch, the way every other filter does. */
async function BudgetTabs({ tabs }: { readonly tabs: readonly BudgetTab[] }) {
  const t = await getT();
  return (
    <nav aria-label={t("Shared budgets")} className="seg max-w-full overflow-x-auto">
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          href={tab.href}
          aria-current={tab.isCurrent ? "true" : undefined}
          className="seg-opt"
        >
          {tab.name}
        </Link>
      ))}
    </nav>
  );
}

/** Steps through the months; there is nothing after the current one to step to. */
async function MonthSwitch({ nav }: { readonly nav: MonthNav }) {
  const t = await getT();
  return (
    <nav aria-label={t("Month")} className="flex items-center gap-2">
      <Link
        href={nav.previousHref}
        className="btn btn-secondary btn-icon"
        aria-label={t("Previous month")}
        title={t("Previous month")}
      >
        <Icon name="right" size={14} className="rotate-180" />
      </Link>
      <span className="text-row min-w-[112px] text-center font-semibold">{nav.label}</span>
      {nav.nextHref ? (
        <Link
          href={nav.nextHref}
          className="btn btn-secondary btn-icon"
          aria-label={t("Next month")}
          title={t("Next month")}
        >
          <Icon name="right" size={14} />
        </Link>
      ) : (
        <button type="button" disabled className="btn btn-secondary btn-icon" aria-label={t("Next month")}>
          <Icon name="right" size={14} />
        </button>
      )}
    </nav>
  );
}

async function EmptyScreen() {
  const t = await getT();
  return (
    <SplitGrid minWidth={320} ratio={1} align="stretch">
      <SectionPanel
        title={t("Start a shared budget")}
        description={t("You become its owner, and invite whoever you keep it with.")}
        bodyClassName="mt-4"
      >
        <NewSharedBudgetForm />
      </SectionPanel>
      <SectionPanel title={t("How it works")} bodyClassName="mt-4">
        <HowItWorks t={t} />
      </SectionPanel>
    </SplitGrid>
  );
}

const HOW_IT_WORKS = [
  {
    id: "categories",
    icon: "tag",
    text: "The owner splits the budget into categories, each with a monthly limit. The shared limit is their sum.",
  },
  {
    id: "entries",
    icon: "users",
    text: "Every member records what they put into the pot and what they spent from it, under a category.",
  },
  {
    id: "private",
    icon: "lock",
    text: "It is a ledger of its own: nothing is copied into anyone's transactions, and no wallet balance moves.",
  },
  {
    id: "month",
    icon: "calendar",
    text: "Figures run per calendar month, so each month starts again from zero.",
  },
] as const;

function HowItWorks({ t }: { readonly t: Translate }) {
  return (
    <ol className="flex flex-col gap-3.5">
      {HOW_IT_WORKS.map((line) => (
        <li key={line.id} className="flex items-start gap-3">
          <IconTile name={line.icon} dense />
          <p className="text-note text-muted pt-1.5">{t(line.text)}</p>
        </li>
      ))}
    </ol>
  );
}

/* ── the budget ────────────────────────────────────────────────────────── */

function BudgetScreen({
  budget,
  tabs,
  today,
}: {
  readonly budget: SharedBudgetView;
  readonly tabs: readonly BudgetTab[];
  readonly today: string;
}) {
  return (
    <>
      <BudgetHead budget={budget} tabs={tabs} />

      <StatRow stats={budget.stats} size="regular" />

      <SplitGrid align="stretch">
        <CategoriesPanel budget={budget} />
        <MembersPanel budget={budget} />
      </SplitGrid>

      <EntriesPanel budget={budget} today={today} />
    </>
  );
}

/**
 * Which budget this is and what can be done to it as a whole. The screen's
 * own title is the generic "Shared budget", so the name has to be stated
 * here, above the figures it owns.
 */
function BudgetHead({
  budget,
  tabs,
}: {
  readonly budget: SharedBudgetView;
  readonly tabs: readonly BudgetTab[];
}) {
  return (
    <div className="flex flex-col gap-4">
      {tabs.length > 1 ? <BudgetTabs tabs={tabs} /> : null}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <span className="accent-glass grid size-[42px] flex-none place-items-center rounded-[var(--radius-control)]">
          <Icon name="users" size={19} />
        </span>
        <div className="min-w-0 flex-[1_1_12rem]">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-[19px] font-semibold tracking-[-0.025em]">
              {budget.name}
            </h2>
            <Tag variant={budget.isOwner ? "accent" : "neutral"}>{budget.roleLabel}</Tag>
          </div>
          <p className="text-meta text-muted mt-0.5 sm:truncate">{budget.meta}</p>
        </div>
        <MonthSwitch nav={budget.monthNav} />
        <div className="flex flex-none items-center gap-2">
          <NewSharedBudgetButton />
          <BudgetSettingsButton budgetId={budget.id} name={budget.name} isOwner={budget.isOwner} />
        </div>
      </div>
    </div>
  );
}

async function CategoriesPanel({ budget }: { readonly budget: SharedBudgetView }) {
  const t = await getT();
  const subtitle = budget.isPastMonth
    ? t("Spending in {month}, against the limits as they are now", { month: budget.month })
    : t("Each with a monthly limit; the shared limit is their sum");

  return (
    <Panel className="flex flex-col">
      <PanelHeader
        title={t("Categories")}
        subtitle={subtitle}
        action={
          budget.isOwner && !budget.isPastMonth ? (
            <AddCategoryButton budgetId={budget.id} currency={budget.currency} />
          ) : null
        }
      />
      <CategoryList budget={budget} />
    </Panel>
  );
}

async function CategoryList({ budget }: { readonly budget: SharedBudgetView }) {
  const t = await getT();
  if (budget.categories.length === 0) {
    return (
      <PanelNotice>
        {budget.isOwner
          ? t("No categories yet. Add one; the shared limit is their sum.")
          : t("No categories yet. The owner adds them.")}
      </PanelNotice>
    );
  }

  return (
    <ul className="panel-pad flex flex-col gap-4">
      {budget.categories.map((category) => (
        <li key={category.id} className="flex items-center gap-2.5">
          <div className="min-w-0 flex-1">
            <MeterRow
              label={category.label}
              spent={category.spent}
              limit={category.limit}
              width={category.width}
              fillClass={BG_TONE[category.tone]}
            />
          </div>
          {budget.isOwner && !budget.isPastMonth ? (
            <EditCategoryButton
              budgetId={budget.id}
              currency={budget.currency}
              draft={category.draft}
            />
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** What closes a row: side by side, or stacked on a phone so the text keeps its width. */
const ROW_END = "flex flex-none items-center gap-3 max-sm:flex-col max-sm:items-end max-sm:gap-1.5";

async function MembersPanel({ budget }: { readonly budget: SharedBudgetView }) {
  const t = await getT();
  return (
    <Panel className="flex flex-col">
      <PanelHeader
        title={t("Members")}
        subtitle={t("What each person spent from the pot in {month}", { month: budget.month })}
        action={
          budget.isOwner ? (
            <InviteMemberButton budgetId={budget.id} budgetName={budget.name} />
          ) : null
        }
      />

      {/* Who spent what, as shares of the shared limit. */}
      {budget.splits.length > 0 ? (
        <div className="panel-pad border-divider border-b">
          <StackedBar
            segments={budget.splits.map((split) => ({
              id: split.id,
              width: split.width,
              fillClass: split.fillClass,
            }))}
          />
          <LegendList className="mt-2.5">
            {budget.splits.map((split) => (
              <LegendItem key={split.id} label={split.label} fillClass={split.fillClass} />
            ))}
          </LegendList>
          {budget.formerNote ? (
            <p className="text-meta text-muted mt-2">{budget.formerNote}</p>
          ) : null}
        </div>
      ) : null}

      <ul>
        {budget.members.map((member) => (
          <li key={member.id} className="panel-row flex items-center gap-3 last:border-b-0">
            <Avatar name={member.name} size={34} highlight={member.isOwner} />
            <div className="min-w-0 flex-1">
              <p className={cx("text-row truncate", member.isInvited && "text-muted")}>
                {member.name}
              </p>
              <p className="text-meta text-muted mt-px [overflow-wrap:anywhere] sm:truncate">{member.line}</p>
            </div>
            <div className={ROW_END}>
              <Tag variant={member.isOwner ? "accent" : "neutral"}>{member.role}</Tag>
              {member.canRemove ? (
                <RemoveMemberButton
                  budgetId={budget.id}
                  memberId={member.id}
                  name={member.name}
                  isInvited={member.isInvited}
                />
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

async function EntriesPanel({
  budget,
  today,
}: {
  readonly budget: SharedBudgetView;
  readonly today: string;
}) {
  const t = await getT();
  return (
    <Panel>
      <PanelHeader
        title={budget.isPastMonth ? t("Entries") : t("This month")}
        subtitle={t("Entries in {month}, newest first", { month: budget.month })}
        action={
          budget.isPastMonth ? null : (
            <RecordEntryButton
              budgetId={budget.id}
              budgetName={budget.name}
              currency={budget.currency}
              today={today}
              categories={budget.categoryChoices}
            />
          )
        }
      />
      {budget.entriesError ? (
        <PanelNotice tone="expense">{budget.entriesError}</PanelNotice>
      ) : null}
      {budget.entries.length === 0 && !budget.entriesError ? (
        <PanelNotice>
          {budget.isPastMonth
            ? t("Nothing was recorded in {month}.", { month: budget.month })
            : t("Nothing recorded this month yet.")}
        </PanelNotice>
      ) : null}
      <ul>
        {budget.entries.map((entry) => (
          <EntryRow key={entry.id} budgetId={budget.id} entry={entry} />
        ))}
      </ul>
    </Panel>
  );
}

/** Money in wears the income tone and an arrow in; spending, the plain ink and an arrow out. */
function EntryRow({
  budgetId,
  entry,
}: {
  readonly budgetId: string;
  readonly entry: SharedEntryRow;
}) {
  return (
    <li className="panel-row row-hover flex items-center gap-3 last:border-b-0">
      <IconTile
        name={entry.isContribution ? "arrow-down" : "arrow-up"}
        tone={entry.isContribution ? "income" : "muted"}
        dense
      />
      <div className="min-w-0 flex-1">
        <p className="text-row truncate">{entry.title}</p>
        <p className="text-meta text-muted mt-px sm:truncate">{entry.meta}</p>
      </div>
      <div className={ROW_END}>
        <span
          className={cx(
            "text-row flex-none font-semibold tabular-nums",
            entry.isContribution ? "text-income" : "text-text",
          )}
        >
          {entry.amount}
        </span>
        {entry.canDelete ? (
          <RemoveEntryButton
            budgetId={budgetId}
            entryId={entry.id}
            label={`${entry.title} ${entry.amount}`}
          />
        ) : (
          <span aria-hidden="true" className="size-[30px] flex-none" />
        )}
      </div>
    </li>
  );
}
