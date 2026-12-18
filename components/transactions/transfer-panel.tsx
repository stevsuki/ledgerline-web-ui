import { TransferButton } from "@/components/ui/action-button";
import { Icon } from "@/components/ui/icon";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { Panel, PanelHeader, PanelNotice } from "@/components/ui/panel";
import { IconTile } from "@/components/ui/primitives";
import type { Paged } from "@/lib/pagination";
import type { RawSearchParams } from "@/lib/search-params";
import type { TransferItem } from "@/types/ledger";
import { getT } from "@/lib/i18n/server";

/** The wallets screen's transfers: what moved a balance without being spent. */

async function TransferRow({ item }: { readonly item: TransferItem }) {
  const t = await getT();
  return (
    <li className="panel-row flex items-center gap-3">
      <IconTile name="swap" />
      <div className="min-w-0 flex-1">
        <p className="text-row truncate">{item.route}</p>
        <p className="text-meta text-muted mt-px truncate">{item.meta}</p>
      </div>
      <div className="text-right">
        <p className="text-row font-[family-name:var(--font-heading)] font-semibold tabular-nums">
          {item.amount}
        </p>
        {item.received ? (
          <p className="text-meta text-muted mt-px tabular-nums">
            {item.received}
          </p>
        ) : null}
      </div>
      <TransferButton
        draft={item.draft}
        className="btn btn-icon btn-row"
        label={t("Edit transfer {route}", { route: item.route })}
      >
        <Icon name="pencil" size={14} />
      </TransferButton>
    </li>
  );
}

export async function TransferPanel({
  paged,
  error,
  sizes,
  basePath,
  params,
}: {
  readonly paged: Paged<TransferItem>;
  readonly error: string;
  readonly sizes: readonly number[];
  readonly basePath: string;
  readonly params: RawSearchParams;
}) {
  const t = await getT();
  return (
    <Panel>
      <PanelHeader
        title={t("Transfers")}
        subtitle={t("Money moved between your own wallets — neither income nor spending.")}
        action={
          <TransferButton className="btn btn-primary flex-none">
            <Icon name="plus" size={15} />{t("New")}</TransferButton>
        }
      />
      {error ? <PanelNotice tone="expense">{error}</PanelNotice> : null}
      {!error && paged.total === 0 ? (
        <PanelNotice>{t("None yet. Topping up an e-wallet or drawing cash belongs here, so it is not counted as spending.")}</PanelNotice>
      ) : null}
      {paged.total > 0 ? (
        <>
          <ul>
            {paged.items.map((item) => (
              <TransferRow key={item.id} item={item} />
            ))}
          </ul>
          <PaginationBar
            paged={paged}
            basePath={basePath}
            params={params}
            unit="transfers"
            sizes={sizes}
            formId="transfers"
          />
        </>
      ) : null}
    </Panel>
  );
}
