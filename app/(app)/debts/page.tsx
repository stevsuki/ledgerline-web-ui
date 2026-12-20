import { AddDebtCard, DebtCardActions, DebtEditorProvider } from "@/components/debts/debt-editor";
import { AppScreen } from "@/components/shell/app-screen";
import { CardGrid, ScreenStack } from "@/components/ui/layout";
import { Panel, PanelHeader, PanelNotice } from "@/components/ui/panel";
import { ProgressTrack } from "@/components/ui/primitives";
import { StatRow } from "@/components/ui/stats";
import { getDebtsScreen, type DebtCard } from "@/lib/data/debts";
import type { DebtDirection } from "@/lib/debt-fields";
import { toTrackWidth } from "@/lib/format";
import { titled } from "@/lib/i18n/metadata";
import { getT } from "@/lib/i18n/server";
import { PAGE_META } from "@/lib/nav";
import { TEXT_TONE, cx } from "@/lib/tone";

export const generateMetadata = titled(PAGE_META.debts.title);

export default async function DebtsPage() {
  const t = await getT();
  const screen = await getDebtsScreen();

  return (
    <AppScreen page="debts" title={t(PAGE_META.debts.title)} subtitle={screen.subtitle}>
      <DebtEditorProvider wallets={screen.wallets} today={screen.today} newDraft={screen.draft}>
        <ScreenStack>
          {screen.error ? <PanelNotice tone="expense">{screen.error}</PanelNotice> : null}

          {screen.stats.length > 0 ? <StatRow stats={screen.stats} size="regular" /> : null}

          <DebtSection
            title={t("You owe")}
            description={t("Money you borrowed. Repaying it takes money out of a wallet.")}
            direction="payable"
            cards={screen.payable}
          />
          <DebtSection
            title={t("Owed to you")}
            description={t("Money you lent. Being paid back brings money into a wallet.")}
            direction="receivable"
            cards={screen.receivable}
          />

          {screen.settled.length > 0 ? (
            <Panel>
              <PanelHeader title={t("Settled")} />
              <ul>
                {screen.settled.map((card) => (
                  <SettledRow key={card.id} card={card} />
                ))}
              </ul>
            </Panel>
          ) : null}
        </ScreenStack>
      </DebtEditorProvider>
    </AppScreen>
  );
}

async function DebtSection({
  title,
  description,
  direction,
  cards,
}: {
  readonly title: string;
  readonly description: string;
  readonly direction: DebtDirection;
  readonly cards: readonly DebtCard[];
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="px-1">
        <h2 className="panel-title">{title}</h2>
        <p className="text-meta text-muted mt-0.5">{description}</p>
      </div>
      <CardGrid minWidth={300}>
        {cards.map((card) => (
          <DebtCardPanel key={card.id} card={card} />
        ))}
        <AddDebtCard direction={direction} />
      </CardGrid>
    </section>
  );
}

async function DebtCardPanel({ card }: { readonly card: DebtCard }) {
  const t = await getT();
  const fill = card.direction === "payable" ? "bg-expense" : "bg-income";

  return (
    <Panel className="panel-live panel-tinted flex flex-col p-5 [--tint:var(--hue)]">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[14.5px] font-semibold">{card.counterparty}</h3>
          <p className="text-meta text-muted mt-px sm:truncate">{card.meta}</p>
        </div>
        <span className={cx("text-meta flex-none font-semibold", TEXT_TONE[card.statusTone])}>{card.status}</span>
      </div>

      <p className="mt-4 flex flex-wrap items-baseline gap-x-2">
        <span className="text-[25px] font-semibold tracking-[-0.03em] tabular-nums">{card.outstanding}</span>
        <span className="text-muted text-note">{t("left of {amount}", { amount: card.amount })}</span>
      </p>

      <ProgressTrack className="mt-3" width={toTrackWidth(card.percent / 100)} fillClass={fill} small />
      <p className="text-meta text-muted mt-1.5 tabular-nums">
        {t("{paid} paid · {percent}%", { paid: card.paid, percent: card.percent })}
      </p>
      {card.note ? <p className="text-meta text-muted mt-1 sm:truncate">{card.note}</p> : null}

      <DebtCardActions card={card} />
    </Panel>
  );
}

async function SettledRow({ card }: { readonly card: DebtCard }) {
  const t = await getT();
  return (
    <li className="panel-row flex items-center gap-3 py-3.5">
      <div className="min-w-0 flex-1">
        <p className="text-row truncate">{card.counterparty}</p>
        <p className="text-meta text-muted mt-px sm:truncate">
          {`${card.direction === "payable" ? t("Borrowed") : t("Lent")} · ${card.meta}`}
        </p>
      </div>
      <span className="text-row flex-none font-semibold tabular-nums">{card.amount}</span>
      <span className={cx("text-meta hidden flex-none sm:inline", TEXT_TONE[card.statusTone])}>{card.status}</span>
      <DebtCardActions card={card} className="flex-none" />
    </li>
  );
}
