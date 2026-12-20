import Link from "next/link";
import type { ReactNode } from "react";

import { DashboardGreeting } from "@/components/dashboard/greeting";
import { Icon } from "@/components/ui/icon";
import type { IconName } from "@/components/ui/icon-sprite";
import { changeDashboardLayoutAction } from "@/lib/dashboard/actions";
import {
  CHART_LABEL,
  DASHBOARD_WIDGETS,
  chartChoices,
  LAYOUT_FIELD,
  RESET_OP,
  WIDGET_META,
  type DashboardLayout,
  type LayoutOp,
  type WidgetPlacement,
  type WidgetWidth,
} from "@/lib/dashboard-layout";
import { getT } from "@/lib/i18n/server";

/**
 * Arranging the dashboard, drawn on the dashboard itself.
 *
 * Every control here is a submit button in a plain form over one Server
 * Action, so there is no client component and no state: a click is a round
 * trip that rewrites the cookie and brings the screen back re-laid. That is
 * also what makes it work with a keyboard, a screen reader and a phone, none
 * of which drag well.
 */

const WIDTH_LABEL: Readonly<Record<WidgetWidth, string>> = {
  half: "Half",
  full: "Full",
};

const WIDTHS: readonly WidgetWidth[] = ["half", "full"];

function MoveButton({
  op,
  icon,
  label,
  disabled,
}: {
  readonly op: LayoutOp;
  readonly icon: IconName;
  readonly label: string;
  readonly disabled: boolean;
}) {
  return (
    <button
      type="submit"
      name={LAYOUT_FIELD.op}
      value={op}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="btn btn-secondary btn-icon"
    >
      <Icon name={icon} size={15} />
    </button>
  );
}

/** The bar over a panel while the dashboard is being arranged. */
export async function WidgetEditBar({
  placement,
  isFirst,
  isLast,
}: {
  readonly placement: WidgetPlacement;
  readonly isFirst: boolean;
  readonly isLast: boolean;
}) {
  const t = await getT();
  const meta = WIDGET_META[placement.id];
  const title = t(meta.title);
  const charts = chartChoices(placement.id);

  return (
    <form
      action={changeDashboardLayoutAction}
      className="inset flex flex-wrap items-center gap-2 px-3 py-2"
    >
      <input type="hidden" name={LAYOUT_FIELD.widget} value={placement.id} />
      <span className="text-note min-w-0 flex-1 truncate font-semibold max-sm:basis-full">
        {title}
      </span>

      <MoveButton
        op="earlier"
        icon="arrow-up"
        label={t("Move {title} earlier", { title })}
        disabled={isFirst}
      />
      <MoveButton
        op="later"
        icon="arrow-down"
        label={t("Move {title} later", { title })}
        disabled={isLast}
      />

      {meta.resizable ? (
        <div className="seg" role="group" aria-label={t("{title} width", { title })}>
          {WIDTHS.map((width) => (
            <button
              key={width}
              type="submit"
              name={LAYOUT_FIELD.op}
              value={width}
              aria-pressed={placement.width === width}
              className="seg-opt"
            >
              {t(WIDTH_LABEL[width])}
            </button>
          ))}
        </div>
      ) : null}

      <button
        type="submit"
        name={LAYOUT_FIELD.op}
        value="hide"
        className="btn btn-secondary text-note"
      >{t("Hide")}</button>

      {charts.length > 0 ? (
        <div className="flex w-full flex-wrap items-center gap-2">
          <span className="text-meta text-muted">{t("Chart")}</span>
          {/* Five names outrun a half panel on a phone, so the row scrolls rather than the page. */}
          <div
            className="seg max-w-full overflow-x-auto"
            role="group"
            aria-label={t("{title} chart", { title })}
          >
            {charts.map((kind) => (
              <button
                key={kind}
                type="submit"
                name={LAYOUT_FIELD.chart}
                value={kind}
                aria-pressed={placement.chart === kind}
                className="seg-opt"
              >
                {t(CHART_LABEL[kind])}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </form>
  );
}

/** A panel and, while arranging, the bar that moves it. */
export function WidgetSlot({
  editBar,
  children,
}: {
  readonly editBar: ReactNode;
  readonly children: ReactNode;
}) {
  if (editBar === null) {
    return children;
  }
  return (
    // A move remounts the row, which would replay each panel's rise; while
    // arranging, panels hold still.
    <div className="flex min-w-0 flex-col gap-2 [&_.animate-pop]:animate-none [&>.panel]:flex-1">
      {editBar}
      {children}
    </div>
  );
}

/** The way in, and — once in — what is going on and the way back out. */
export async function LayoutToolbar({
  fullName,
  editing,
  editHref,
  doneHref,
}: {
  readonly fullName: string;
  readonly editing: boolean;
  readonly editHref: string;
  readonly doneHref: string;
}) {
  const t = await getT();
  if (!editing) {
    return (
      // A quiet link rather than a boxed control: it is a way into a mode,
      // not an action on the figures, so it shares the greeting's row.
      <div className="flex items-end gap-3">
        <DashboardGreeting fullName={fullName} />
        <Link
          href={editHref}
          className="btn btn-ghost text-note text-muted hover:text-text px-2.5"
        >
          <Icon name="pencil" size={14} />{t("Customise")}</Link>
      </div>
    );
  }

  return (
    <div className="border-accent/45 bg-accent/[0.09] flex flex-wrap items-center gap-3 rounded-[var(--radius-panel)] border px-4 py-3">
      <div className="min-w-0 flex-[1_1_12rem]">
        <p className="text-row font-semibold">{t("Arranging your dashboard")}</p>
        <p className="text-meta text-muted mt-px">{t("Move, resize or hide a panel, or redraw a chart. Each change is saved as you make it, on this browser.")}</p>
      </div>
      <form action={changeDashboardLayoutAction}>
        <button
          type="submit"
          name={LAYOUT_FIELD.op}
          value={RESET_OP}
          className="btn btn-secondary text-note"
        >{t("Reset")}</button>
      </form>
      <Link href={doneHref} className="btn btn-primary text-note">
        <Icon name="check" size={14} />{t("Done")}</Link>
    </div>
  );
}

/** What was taken off the screen, each with the way back. */
export async function HiddenWidgets({
  hidden,
}: {
  readonly hidden: DashboardLayout;
}) {
  const t = await getT();
  if (hidden.length === 0) {
    return null;
  }

  return (
    <section className="inset panel-pad" aria-labelledby="hidden-panels">
      <h2 id="hidden-panels" className="panel-kicker">{t("Hidden panels")}</h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        {hidden.map((placement) => (
          <li key={placement.id}>
            <form action={changeDashboardLayoutAction}>
              <input
                type="hidden"
                name={LAYOUT_FIELD.widget}
                value={placement.id}
              />
              <button
                type="submit"
                name={LAYOUT_FIELD.op}
                value="show"
                className="btn btn-secondary text-note"
              >
                <Icon name="plus" size={14} />
                {t(WIDGET_META[placement.id].title)}
              </button>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Said when every panel has been hidden, so the screen is not just blank. */
export async function EmptyDashboard({ editHref }: { readonly editHref: string }) {
  const t = await getT();
  return (
    <div className="inset panel-pad flex flex-wrap items-center gap-3">
      <p className="text-row min-w-0 flex-1">{t("All {count} panels are hidden.", { count: DASHBOARD_WIDGETS.length })}</p>
      <Link href={editHref} className="btn btn-secondary text-note">{t("Choose what to show")}<Icon name="right" size={14} />
      </Link>
    </div>
  );
}
