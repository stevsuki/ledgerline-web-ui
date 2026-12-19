
import { AppScreen } from "@/components/shell/app-screen";
import { TransferPanel } from "@/components/transactions/transfer-panel";
import { CardGrid, ScreenStack, SplitGrid } from "@/components/ui/layout";
import { Panel, PanelNotice, SectionPanel } from "@/components/ui/panel";
import { IconTile, Tag } from "@/components/ui/primitives";
import { RollingFigure } from "@/components/ui/rolling-figure";
import { ShareStrip } from "@/components/ui/share-strip";
import { NetWorthChart } from "@/components/wallets/net-worth-chart";
import {
  AddWalletCard,
  EditWalletButton,
  WalletEditorProvider,
} from "@/components/wallets/wallet-editor";
import { canReadMenu } from "@/lib/access/menus";
import { requireProfile } from "@/lib/auth/session";
import { getNetWorthScreen, type NetWorthScreen } from "@/lib/data/net-worth";
import { TRANSFER_PAGE_SIZES, getTransfers } from "@/lib/data/transfers";
import { WALLET_KIND_OPTIONS, getWalletsScreen } from "@/lib/data/wallets";
import { PAGE_META } from "@/lib/nav";
import { readPage, readSize } from "@/lib/search-params";
import { TEXT_TONE, cx } from "@/lib/tone";
import { CURRENCY_OPTIONS } from "@/lib/wallet-fields";
import type { RampStep, WalletCard, WalletSummary } from "@/types/ledger";
import { titled } from "@/lib/i18n/metadata";
import { translateLabels } from "@/lib/i18n/translate";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = titled(PAGE_META.wallets.title);

const BASE_PATH = "/wallets";

/** Transfers are recorded from the ledger's sheet, so they sit behind its menu. */
const TRANSACTIONS_MENU = "transactions";
/** Below this there is nowhere to move money to. */
const MIN_TRANSFER_WALLETS = 2;

/** A card wears the colour of its share of the bar above, so the two read as one. */
const TINT: Readonly<Record<RampStep, string>> = {
  c1: "[--tint:var(--color-c1)]",
  c2: "[--tint:var(--color-c2)]",
  c3: "[--tint:var(--color-c3)]",
  c4: "[--tint:var(--color-c4)]",
  c5: "[--tint:var(--color-c5)]",
  c6: "[--tint:var(--color-c6)]",
  c7: "[--tint:var(--color-c7)]",
};

function WalletTile({ wallet }: { readonly wallet: WalletCard }) {
  return (
    <Panel
      className={cx(
        "panel-live panel-pad flex min-h-[164px] flex-col",
        wallet.color !== null && `panel-tinted ${TINT[wallet.color]}`,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <IconTile
          name={wallet.icon}
          tone={wallet.isNegative ? "expense" : "text"}
        />
        <div className="flex items-center gap-1.5">
          <Tag variant="outline">{wallet.currency}</Tag>
          <EditWalletButton wallet={wallet} />
        </div>
      </div>
      <h2 className="text-row mt-4 font-semibold">{wallet.name}</h2>
      <p className="text-meta text-muted mt-0.5">{wallet.meta}</p>
      <div className="flex-1" />
      <p
        className={cx(
          "mt-3.5 text-[23px] font-semibold tracking-[-0.03em] tabular-nums",
          wallet.isNegative ? TEXT_TONE.expense : TEXT_TONE.text,
        )}
      >
        <RollingFigure value={wallet.balance} />
      </p>
      <p className="text-meta text-muted mt-[3px]">{wallet.sub}</p>
    </Panel>
  );
}

/** The headline figure, and the two things a single total cannot honestly say. */
async function MoneyHeld({ summary }: { readonly summary: WalletSummary }) {
  const t = await getT();
  return (
    <div className="flex flex-col gap-4">
      <div>
        <span className="panel-kicker">{t("Money held")}</span>
        <p className="text-stat mt-2 font-[family-name:var(--font-heading)] font-semibold tracking-[-0.03em] tabular-nums">
          <RollingFigure value={summary.total} />
        </p>
        <p className="text-meta text-muted mt-1">{summary.meta}</p>
      </div>

      {summary.rows.length > 0 ? (
        <dl>
          {summary.rows.map((row) => (
            <div
              key={row.id}
              className="border-divider flex items-baseline justify-between gap-3 border-t py-[11px]"
            >
              <dt className="text-row">{row.label}</dt>
              <dd
                className={cx(
                  "text-row font-semibold tabular-nums",
                  TEXT_TONE[row.tone],
                )}
              >
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}

/**
 * The summary leads the screen: its split is a bar of the very cards printed
 * under it, so the legend and the grid read as one thing.
 */
async function BalanceSummaryPanel({
  summary,
}: {
  readonly summary: WalletSummary;
}) {
  const t = await getT();
  return (
    <SectionPanel
      title={t("Balance summary")}
      description={t("Nothing here syncs — every figure is one you entered.")}
      bodyClassName="mt-4"
    >
      <SplitGrid minWidth={260} ratio={1} gap={28}>
        <MoneyHeld summary={summary} />
        {summary.shares.length > 0 ? (
          <ShareStrip items={summary.shares} />
        ) : null}
      </SplitGrid>
    </SectionPanel>
  );
}

/** A line needs two ends, so a first month states its figure and waits. */
const MIN_MONTHS = 2;

async function NetWorthPanel({ worth }: { readonly worth: NetWorthScreen }) {
  const t = await getT();
  return (
    <SectionPanel title={t("Net worth")} description={worth.note} bodyClassName="mt-4">
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-[26px] font-semibold tracking-[-0.03em] tabular-nums">
          <RollingFigure value={worth.total} />
        </span>
        {worth.change ? (
          <span
            className={cx("text-note font-semibold", TEXT_TONE[worth.changeTone])}
          >
            {worth.change}
          </span>
        ) : null}
      </p>
      <div className="mt-5">
        {worth.columns.length < MIN_MONTHS ? (
          <p className="text-muted text-note">{t("The chart starts once there are two months to join.")}</p>
        ) : (
          <NetWorthChart
            columns={worth.columns}
            ticks={worth.ticks}
            zeroShare={worth.zeroShare}
          />
        )}
      </div>
    </SectionPanel>
  );
}

export default async function WalletsPage(
  props: Readonly<PageProps<"/wallets">>,
) {
  const t = await getT();
  const params = await props.searchParams;
  const { user, menus } = await requireProfile();
  const [{ wallets, summary, error }, worth, transfers] = await Promise.all([
    getWalletsScreen(),
    getNetWorthScreen(),
    canReadMenu(menus, TRANSACTIONS_MENU)
      ? getTransfers(readPage(params), readSize(params, TRANSFER_PAGE_SIZES))
      : null,
  ]);
  const showsTransfers =
    transfers !== null &&
    (wallets.length >= MIN_TRANSFER_WALLETS || transfers.page.total > 0);

  return (
    <AppScreen
      page="wallets"
      title={t(PAGE_META.wallets.title)}
      subtitle={t(PAGE_META.wallets.subtitle)}
    >
      <WalletEditorProvider
        kinds={translateLabels(t, WALLET_KIND_OPTIONS)}
        currencies={translateLabels(t, CURRENCY_OPTIONS)}
        defaultCurrency={user.baseCurrency}
      >
        <ScreenStack>
          {/* A total of Rp0 would be a claim; when the API is silent, say so. */}
          {error ? (
            <Panel>
              <PanelNotice tone="expense">{error}</PanelNotice>
            </Panel>
          ) : (
            <BalanceSummaryPanel summary={summary} />
          )}

          {worth.columns.length > 0 ? <NetWorthPanel worth={worth} /> : null}

          <CardGrid minWidth={262}>
            {wallets.map((wallet) => (
              <WalletTile key={wallet.id} wallet={wallet} />
            ))}

            <AddWalletCard />
          </CardGrid>

          {showsTransfers ? (
            <TransferPanel
              paged={transfers.page}
              error={transfers.error}
              sizes={TRANSFER_PAGE_SIZES}
              basePath={BASE_PATH}
              params={params}
            />
          ) : null}
        </ScreenStack>
      </WalletEditorProvider>
    </AppScreen>
  );
}
