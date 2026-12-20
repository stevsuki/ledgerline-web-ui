
import { AppScreen } from "@/components/shell/app-screen";
import { Icon } from "@/components/ui/icon";
import { ScreenStack, SplitGrid } from "@/components/ui/layout";
import { Panel, PanelHeader, PanelNotice } from "@/components/ui/panel";
import { Tag } from "@/components/ui/primitives";
import { getRemindersScreen } from "@/lib/data/reminders";
import { PAGE_META } from "@/lib/nav";
import { TEXT_TONE, cx } from "@/lib/tone";
import type { Bill, BudgetAlert } from "@/types/ledger";
import { getT } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";

export const generateMetadata = titled(PAGE_META.reminders.title);

export default async function RemindersPage() {
  const t = await getT();
  const screen = await getRemindersScreen();

  return (
    <AppScreen page="reminders" title={t(PAGE_META.reminders.title)} subtitle={screen.subtitle}>
      <ScreenStack>
        {screen.error ? (
          <PanelNotice tone="expense">{screen.error}</PanelNotice>
        ) : null}

        <SplitGrid>
          <Panel>
            <PanelHeader
              title={t("Upcoming bills")}
              action={<Tag>{t("Next {horizonDays} days", { horizonDays: screen.horizonDays })}</Tag>}
            />
            {screen.bills.length === 0 && !screen.error ? (
              <PanelNotice>{t("Nothing on the schedule comes due in this window.")}</PanelNotice>
            ) : null}
            <ul>
              {screen.bills.map((bill) => (
                <BillRow key={bill.id} bill={bill} />
              ))}
            </ul>
          </Panel>

          <div className="flex flex-col gap-5">
            <AlertPanel
              title={t("Budget alerts")}
              alerts={screen.budgetAlerts}
              empty={t("Every budget is under its alert threshold.")}
            />
            <AlertPanel
              title={t("Goals")}
              alerts={screen.goalAlerts}
              empty={t("No goal has been reached or fallen behind.")}
            />
            <AlertPanel
              title={t("Debts")}
              alerts={screen.debtAlerts}
              empty={t("No debt comes due in this window.")}
            />
            <p className="text-meta text-muted px-1">{t("Reminders are read from your schedule, budgets, goals and debts each time you open the app. Nothing is sent by email or message.")}</p>
          </div>
        </SplitGrid>
      </ScreenStack>
    </AppScreen>
  );
}

function BillRow({ bill }: { readonly bill: Bill }) {
  return (
    <li className="panel-row flex items-center gap-3 py-4 sm:gap-3.5">
      <span className="inset grid size-[44px] flex-none place-content-center text-center leading-none">
        <span className="text-muted text-[9.5px] tracking-[0.1em] uppercase">
          {bill.month}
        </span>
        <span className="mt-0.5 text-[15px] font-semibold tabular-nums">
          {bill.day}
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-row truncate">{bill.name}</p>
        <p className="text-meta text-muted mt-px sm:truncate">{bill.meta}</p>
      </div>
      {/* The tag repeats what the date tile already says. */}
      <Tag
        className="hidden sm:inline-flex"
        variant={bill.isImminent ? "accent" : "neutral"}
      >
        {bill.state}
      </Tag>
      <span className="text-row flex-none text-right font-semibold tabular-nums sm:w-[110px]">
        {bill.amount}
      </span>
    </li>
  );
}

function AlertPanel({
  title,
  alerts,
  empty,
}: {
  readonly title: string;
  readonly alerts: readonly BudgetAlert[];
  readonly empty: string;
}) {
  return (
    <Panel>
      <PanelHeader title={title} />
      {alerts.length === 0 ? (
        <p className="panel-pad-x text-meta text-muted pt-1 pb-5">{empty}</p>
      ) : null}
      <ul>
        {alerts.map((alert) => (
          <li key={alert.id} className="panel-row flex items-start gap-[11px] py-4">
            <Icon
              name={alert.icon}
              className={cx("mt-0.5", TEXT_TONE[alert.tone])}
            />
            <div>
              <p className="text-[13px] leading-snug">{alert.title}</p>
              <p className="text-meta text-muted mt-0.5">{alert.meta}</p>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
