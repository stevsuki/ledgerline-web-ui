"use client";

import { useState } from "react";

import { CheckCell } from "@/components/ui/check-cell";
import { Icon } from "@/components/ui/icon";
import { Panel, PanelHeader, PanelNotice } from "@/components/ui/panel";
import { Tag } from "@/components/ui/primitives";
import { StatRow } from "@/components/ui/stats";
import { formatShortDate, isoDayOf } from "@/lib/dates";
import { formatMoney, formatSignedMoney } from "@/lib/format";
import {
  REVIEW_VIEWS,
  needsCategory,
  rowsIn,
  type ReviewRow,
  type ReviewTotals,
  type ReviewView,
} from "@/lib/import-rows";
import { TEXT_TONE, cx } from "@/lib/tone";
import type { CategoryChoice, CategoryKind, CurrencyCode } from "@/types/ledger";
import { plural } from "@/lib/i18n/plural";
import { useT } from "@/lib/i18n/client";

/** Every row the file held, each kept or left out before anything is saved. */

/** A year of statement is a thousand selects; nobody reads them all at once. */
const ROWS_SHOWN = 50;

const VIEW_LABEL: Readonly<Record<ReviewView, string>> = {
  all: "All",
  category: "Needs a category",
  recorded: "Already recorded",
};

const KIND_LABEL: Readonly<Record<CategoryKind, string>> = {
  expense: "Money out",
  income: "Money in",
};

const KINDS: readonly CategoryKind[] = ["expense", "income"];

const EMPTY_VIEW: Readonly<Record<ReviewView, string>> = {
  all: "The file held no rows.",
  category: "Every row you are keeping has a category.",
  recorded: "Nothing in this file looks already recorded.",
};

function CategoryOptions({
  categories,
  kind,
}: {
  readonly categories: readonly CategoryChoice[];
  readonly kind: CategoryKind;
}) {
  const t = useT();
  return (
    <>
      <option value="">{t("Pick a category")}</option>
      {categories
        .filter((option) => option.kind === kind)
        .map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
    </>
  );
}

function ImportRowLine({
  row,
  currency,
  categories,
  onChange,
}: {
  readonly row: ReviewRow;
  readonly currency: CurrencyCode;
  readonly categories: readonly CategoryChoice[];
  readonly onChange: (next: ReviewRow) => void;
}) {
  const t = useT();
  return (
    <li
      className={cx(
        "panel-row grid grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 md:grid-cols-[22px_96px_minmax(0,1fr)_200px_130px]",
        !row.isKept && "opacity-55",
      )}
    >
      <CheckCell
        checked={row.isKept}
        label={t("Import {name}", { name: row.name })}
        onToggle={() => onChange({ ...row, isKept: !row.isKept })}
      />
      <span className="text-meta text-muted hidden tabular-nums md:block">
        {formatShortDate(t, isoDayOf(row.occurredAt))}
      </span>
      <div className="min-w-0">
        <input
          className="input"
          aria-label={t("Description of row {line}", { line: row.line })}
          value={row.name}
          disabled={!row.isKept}
          onChange={(event) => onChange({ ...row, name: event.target.value })}
        />
        {row.match ? (
          <p className="text-meta text-warn mt-1 truncate">{t("Looks recorded already: {matchName}", { matchName: row.matchName })}
          </p>
        ) : null}
      </div>
      <select
        className={cx(
          "input col-start-2 col-end-4 md:col-auto",
          needsCategory(row) && "input-invalid",
        )}
        aria-label={t("Category of {name}", { name: row.name })}
        value={row.categoryId}
        disabled={!row.isKept}
        onChange={(event) =>
          onChange({ ...row, categoryId: event.target.value })
        }
      >
        <CategoryOptions categories={categories} kind={row.type} />
      </select>
      <span
        className={cx(
          "text-row col-start-3 row-start-1 text-right font-semibold tabular-nums md:col-auto md:row-auto",
          row.amount > 0 ? TEXT_TONE.income : TEXT_TONE.text,
        )}
      >
        {formatSignedMoney(row.amount, currency)}
        <span className="text-meta text-muted block font-normal md:hidden">
          {formatShortDate(t, isoDayOf(row.occurredAt))}
        </span>
      </span>
    </li>
  );
}

/** One choice for every row still blank, since most leftovers are the same thing. */
function FillCategories({
  totals,
  categories,
  onFill,
}: {
  readonly totals: ReviewTotals;
  readonly categories: readonly CategoryChoice[];
  readonly onFill: (kind: CategoryKind, categoryId: string) => void;
}) {
  const t = useT();
  return (
    <div className="flex flex-wrap gap-3">
      {KINDS.filter((kind) => totals.uncategorised[kind] > 0).map((kind) => (
        <div key={kind} className="field min-w-55">
          <label htmlFor={`import-fill-${kind}`}>
            {t("{kind} with no category ({count})", { kind: t(KIND_LABEL[kind]), count: totals.uncategorised[kind] })}</label>
          <select
            id={`import-fill-${kind}`}
            className="input"
            value=""
            onChange={(event) => onFill(kind, event.target.value)}
          >
            <CategoryOptions categories={categories} kind={kind} />
          </select>
        </div>
      ))}
    </div>
  );
}

export function ImportReview({
  rows,
  totals,
  currency,
  walletName,
  skippedLines,
  categories,
  isImporting,
  onChange,
  onImport,
}: {
  readonly rows: readonly ReviewRow[];
  readonly totals: ReviewTotals;
  readonly currency: CurrencyCode;
  readonly walletName: string;
  readonly skippedLines: number;
  readonly categories: readonly CategoryChoice[];
  readonly isImporting: boolean;
  readonly onChange: (next: readonly ReviewRow[]) => void;
  readonly onImport: () => void;
}) {
  const t = useT();
  const [view, setView] = useState<ReviewView>("all");
  const [shown, setShown] = useState(ROWS_SHOWN);

  const visible = rowsIn(rows, view);
  const blanks = totals.uncategorised.expense + totals.uncategorised.income;

  function replace(next: ReviewRow) {
    onChange(rows.map((row) => (row.line === next.line ? next : row)));
  }

  function fill(kind: CategoryKind, categoryId: string) {
    onChange(
      rows.map((row) =>
        needsCategory(row) && row.type === kind ? { ...row, categoryId } : row,
      ),
    );
  }

  return (
    <>
      <StatRow
        size="compact"
        stats={[
          {
            id: "kept",
            label: t("Importing"),
            value: t("{kept} of {count}", {
              kept: totals.kept,
              count: rows.length,
            }),
            tone: "text",
          },
          {
            id: "in",
            label: t("Money in"),
            value: formatMoney(totals.moneyIn, currency),
            tone: "income",
          },
          {
            id: "out",
            label: t("Money out"),
            value: formatMoney(totals.moneyOut, currency),
            tone: "expense",
          },
        ]}
      />

      <Panel>
        <PanelHeader
          title={t("Check the rows")}
          subtitle={t("Untick what should not come in. Money moved between your own wallets is a transfer, not spending: untick it and record it on the wallets screen.")}
          action={
            <button
              type="button"
              className="btn btn-primary flex-none"
              disabled={isImporting || totals.kept === 0 || blanks > 0}
              onClick={onImport}
            >
              {isImporting
                ? t("Importing…")
                : t("Import {count}", { count: totals.kept })}
            </button>
          }
        />

        <div className="panel-pad-x flex flex-col gap-3.5 py-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="seg" role="group" aria-label={t("Which rows to show")}>
              {REVIEW_VIEWS.map((option) => (
                <button
                  key={option}
                  type="button"
                  className="seg-opt"
                  aria-pressed={view === option}
                  onClick={() => {
                    setView(option);
                    setShown(ROWS_SHOWN);
                  }}
                >
                  {t(VIEW_LABEL[option])}
                </button>
              ))}
            </div>
            {skippedLines > 0 ? (
              <Tag>
                {t("{lines} skipped: no date or amount", { lines: plural(t, skippedLines, "line") })}</Tag>
            ) : null}
          </div>

          {blanks > 0 ? (
            <FillCategories
              totals={totals}
              categories={categories}
              onFill={fill}
            />
          ) : null}

          {totals.beforeBalance > 0 ? (
            <p className="text-meta text-muted flex items-start gap-2">
              <Icon name="wallet" size={14} className="mt-px flex-none" />
              <span>
                {t("{beforeBalance} of these happened before the balance of {walletName} was last stated, so they count in your reports but leave that balance as it is.", { beforeBalance: totals.beforeBalance, walletName })}</span>
            </p>
          ) : null}
        </div>

        {visible.length === 0 ? (
          <PanelNotice>{t(EMPTY_VIEW[view])}</PanelNotice>
        ) : (
          <ul className="border-divider border-t">
            {visible.slice(0, shown).map((row) => (
              <ImportRowLine
                key={row.line}
                row={row}
                currency={currency}
                categories={categories}
                onChange={replace}
              />
            ))}
          </ul>
        )}

        {visible.length > shown ? (
          <div className="panel-pad-x py-4">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShown((count) => count + ROWS_SHOWN)}
            >{t("Show more ({count} left)", { count: visible.length - shown })}</button>
          </div>
        ) : null}
      </Panel>
    </>
  );
}
