import Link from "next/link";

import { AppScreen } from "@/components/shell/app-screen";
import { ExportMenu } from "@/components/transactions/export-menu";
import { LedgerRow } from "@/components/transactions/rows";
import { OpenTransactionButton } from "@/components/ui/action-button";
import { FilterForm } from "@/components/ui/filter-form";
import { Icon } from "@/components/ui/icon";
import { ScreenStack } from "@/components/ui/layout";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { Panel } from "@/components/ui/panel";
import { EmptyState } from "@/components/ui/primitives";
import { StatRow } from "@/components/ui/stats";
import {
  FilterReset,
  FilterSelect,
  FilterSubmit,
  SearchInput,
} from "@/components/ui/toolbar";
import {
  RANGE_FILTER_OPTIONS,
  TRANSACTION_PAGE_SIZES,
  TYPE_FILTER_OPTIONS,
  getTransactionFilterOptions,
  getTransactions,
  readLedgerFilters,
} from "@/lib/data/transactions";
import { formatSignedSums } from "@/lib/format";
import { PAGE_META } from "@/lib/nav";
import { readPage, readSize } from "@/lib/search-params";
import { getT } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";
import { translateLabels } from "@/lib/i18n/translate";

export const generateMetadata = titled(PAGE_META.transactions.title);

const BASE_PATH = "/transactions";
const IMPORT_PATH = "/transactions/import";

export default async function TransactionsPage(
  props: Readonly<PageProps<"/transactions">>,
) {
  const t = await getT();
  const params = await props.searchParams;

  // The category and wallet dropdowns are read live, so their allowed values
  // are known before a filter can be validated against them.
  const options = await getTransactionFilterOptions();
  const filters = {
    ...readLedgerFilters(params, options),
    page: readPage(params),
    size: readSize(params, TRANSACTION_PAGE_SIZES),
  };

  const { subtitle, groups, stats, page, isEmpty, error } =
    await getTransactions(filters);

  return (
    <AppScreen page="transactions" title={t(PAGE_META.transactions.title)} subtitle={subtitle}>
      <ScreenStack>
        <Panel className="relative p-3.5">
          <FilterForm
            action={BASE_PATH}
            className="filter-bar flex flex-wrap items-end gap-2.5"
          >
            <SearchInput
              id="tx-search"
              name="q"
              label={t("Search transactions")}
              placeholder={t("Merchant or note")}
              defaultValue={filters.query}
              className="filter-wide min-w-47.5 flex-1"
            />
            <FilterSelect
              id="tx-filter-category"
              name="category"
              label={t("Category")}
              options={options.categories}
              value={filters.category}
            />
            <FilterSelect
              id="tx-filter-wallet"
              name="wallet"
              label={t("Wallet")}
              options={options.wallets}
              value={filters.wallet}
            />
            <FilterSelect
              id="tx-filter-range"
              name="range"
              label={t("Date range")}
              options={RANGE_FILTER_OPTIONS.map((range) => ({
                  value: range,
                  label: t(range),
                }))}
              value={filters.range}
              minWidth={140}
            />
            <FilterSelect
              id="tx-filter-type"
              name="type"
              label={t("Type")}
              options={translateLabels(t, TYPE_FILTER_OPTIONS)}
              value={filters.type}
              minWidth={130}
            />
            <FilterSubmit />
            {/* On a phone the three share a line; New is the header's own button there. */}
            <div className="filter-wide flex gap-2 max-sm:[&>*]:flex-1 sm:ml-auto sm:flex-wrap sm:justify-end">
              <FilterReset href={BASE_PATH} />
              <Link href={IMPORT_PATH} className="btn btn-secondary h-9.5">
                <Icon name="arrow-up" size={15} />{t("Import")}</Link>
              <ExportMenu params={params} scope={subtitle} />
              <OpenTransactionButton className="btn btn-primary h-9.5 max-sm:hidden">
                <Icon name="plus" size={15} />{t("New")}</OpenTransactionButton>
            </div>
          </FilterForm>
        </Panel>

        <StatRow stats={stats} size="compact" />

        <Panel>
          {groups.map((group) => (
            <section key={group.day}>
              <h2 className="column-head flex items-center gap-2.5 normal-case">
                <span className="text-[11px] tracking-[0.08em] uppercase sm:tracking-[0.12em]">
                  {group.day}
                </span>
                <span className="flex-1" />
                <span className="text-meta text-muted flex-none tabular-nums">
                  {formatSignedSums(group.net)}
                </span>
              </h2>
              <ul className="cascade">
                {group.items.map((item) => (
                  <LedgerRow key={item.id} item={item} />
                ))}
              </ul>
            </section>
          ))}

          {isEmpty ? (
            <EmptyState
              message={error || t("No transactions match these filters.")}
              resetHref={BASE_PATH}
              resetLabel={error ? t("Try again") : t("Clear them")}
            />
          ) : null}

          <PaginationBar
            paged={page}
            basePath={BASE_PATH}
            params={params}
            unit="entries"
            sizes={TRANSACTION_PAGE_SIZES}
            formId="tx"
          />
        </Panel>
      </ScreenStack>
    </AppScreen>
  );
}
