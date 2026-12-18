"use client";

import { useState, useTransition } from "react";

import { AmountField } from "@/components/transactions/amount-field";
import { StampFields } from "@/components/transactions/stamp-fields";
import { Icon } from "@/components/ui/icon";
import { createCategoryInlineAction } from "@/lib/categories/actions";
import { CATEGORY_NAME_MAX_LENGTH } from "@/lib/category-fields";
import { reshapeFigure } from "@/lib/format";
import type {
  CategoryChoice,
  CategoryKind,
  CurrencyCode,
  TransactionDraft,
  WalletChoice,
} from "@/types/ledger";
import type { Translate } from "@/lib/i18n/translate";
import { useT } from "@/lib/i18n/client";

/** Money in or money out: the half of the sheet that files under a category. */

/** One-tap figures, in the shape each currency's field prints. */
const QUICK_AMOUNTS: Readonly<Record<CurrencyCode, readonly string[]>> = {
  IDR: ["25.000", "62.000", "150.000", "425.000"],
  USD: ["5", "10", "25", "50"],
  SGD: ["5", "10", "25", "50"],
};

/**
 * How full the budget for this category is, or "" when none is measured against
 * it. The categories are the account's own and the budgets are still a fixture,
 * so a case-insensitive match on the name is what carries the ones that line up.
 */
function budgetWidthFor(
  budgetWidths: Readonly<Record<string, string>>,
  category: string,
): string {
  const exact = budgetWidths[category];
  if (exact) {
    return exact;
  }

  const wanted = category.toLowerCase();
  const found = Object.entries(budgetWidths).find(
    ([label]) => label.toLowerCase() === wanted,
  );
  return found?.[1] ?? "";
}

const NEW_CATEGORY_LABEL: Readonly<Record<CategoryKind, string>> = {
  expense: "New expense category",
  income: "New income category",
};

const NO_CATEGORY_NOTE: Readonly<Record<CategoryKind, string>> = {
  expense: "No expense category yet — name the first one with New.",
  income: "No income category yet — name the first one with New.",
};

/** What the impact line says: money in, or spending measured against a limit. */
function impactOf(t: Translate, 
  kind: CategoryKind,
  category: string,
  budgetWidths: Readonly<Record<string, string>>,
): string {
  if (kind === "income") {
    return t("Counts as money in for the month this date falls in.");
  }

  const width = budgetWidthFor(budgetWidths, category);
  if (width === "") {
    return t("Counts against {category}. No budget is measured against it yet.", { category });
  }
  return t("Counts against {category} — that budget sits at {width} of its limit.", { category, width });
}

export function EntryFields({
  kind,
  draft,
  openedAt,
  fieldErrors,
  categories,
  wallets,
  budgetWidths,
}: {
  readonly kind: CategoryKind;
  readonly draft: TransactionDraft;
  readonly openedAt: string;
  readonly fieldErrors: Readonly<Record<string, string>>;
  readonly categories: readonly CategoryChoice[];
  /** Never empty: the sheet sends an account with no wallet elsewhere. */
  readonly wallets: readonly WalletChoice[];
  readonly budgetWidths: Readonly<Record<string, string>>;
}) {
  const t = useT();
  const [amount, setAmount] = useState(draft.amount);
  const [pickedWallet, setPickedWallet] = useState(draft.walletId);
  const [pickedCategory, setPickedCategory] = useState(draft.categoryId);

  // An entry is written in its wallet's currency — the backend refuses any
  // other — so the figure takes that shape the moment the wallet changes.
  const wallet =
    wallets.find((option) => option.id === pickedWallet) ?? wallets[0];
  const { currency } = wallet;

  function pickWallet(next: string) {
    setPickedWallet(next);
    const nextCurrency = wallets.find((option) => option.id === next)?.currency;
    if (nextCurrency && nextCurrency !== currency) {
      setAmount((figure) => reshapeFigure(figure, nextCurrency));
    }
  }

  // A category named here is committed before the transaction is, so it exists
  // whatever happens next. It is held locally as well because the select is fed
  // from the layout, which re-reads on its own schedule — this way the new one
  // is selectable the instant it is made.
  const [minted, setMinted] = useState<readonly CategoryChoice[]>([]);
  const [isNaming, setNaming] = useState(false);
  const [newName, setNewName] = useState("");
  const [nameError, setNameError] = useState("");
  const [isMinting, startMinting] = useTransition();

  const known = [
    ...categories,
    ...minted.filter((row) => !categories.some((option) => option.id === row.id)),
  ];

  // Only the half that can carry this direction is offered, so a pick from the
  // other half falls to the first that fits rather than being posted unseen.
  const offered = known.filter((option) => option.kind === kind);
  const category =
    offered.find((option) => option.id === pickedCategory) ?? offered[0];

  function mintCategory() {
    if (newName.trim() === "") {
      return;
    }
    startMinting(async () => {
      const created = await createCategoryInlineAction(newName, kind);
      if (!created.ok) {
        setNameError(created.error);
        return;
      }
      setMinted((rows) => [...rows, created]);
      setPickedCategory(created.id);
      setNewName("");
      setNameError("");
      setNaming(false);
    });
  }

  return (
    <>
      <AmountField
        name="amount"
        label={t("Amount")}
        currency={currency}
        value={amount}
        onChange={setAmount}
        error={fieldErrors.amount}
        shortcuts={QUICK_AMOUNTS[currency]}
      />

      <div className="field">
        <label htmlFor="tx-name">{t("Description")}</label>
        <input
          id="tx-name"
          name="name"
          className="input"
          required
          defaultValue={draft.name}
          placeholder={t("Kopi Tuku")}
        />
        {fieldErrors.name ? (
          <p className="text-expense text-meta mt-1.5">{fieldErrors.name}</p>
        ) : null}
      </div>

      <div className="field">
        <label htmlFor="tx-category">{t("Category")}</label>
        <div className="flex items-center gap-2">
          <select
            id="tx-category"
            name="category_id"
            className="input min-w-0 flex-1"
            value={category?.id ?? ""}
            onChange={(event) => setPickedCategory(event.target.value)}
          >
            {offered.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
          {/* Nothing fits, rather than nothing exists: the way out is beside the
              select rather than on another screen, because leaving this sheet
              to make a category is where a half-typed entry gets abandoned. */}
          <button
            type="button"
            className="btn btn-secondary text-accent text-note flex-none"
            onClick={() => {
              setNaming(true);
              setNameError("");
            }}
          >
            <Icon name="plus" size={14} />{t("New")}</button>
        </div>

        {isNaming ? (
          <div className="inset mt-2 flex flex-col gap-2 p-3">
            <label htmlFor="tx-new-category" className="panel-kicker">{t(NEW_CATEGORY_LABEL[kind])}</label>
            <div className="flex flex-wrap gap-2">
              <input
                id="tx-new-category"
                className="input min-w-0 flex-1"
                value={newName}
                maxLength={CATEGORY_NAME_MAX_LENGTH}
                placeholder={t("Course fees")}
                onChange={(event) => setNewName(event.target.value)}
                // Enter here would submit the transaction around it, which is
                // not what somebody naming a category just asked for.
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    mintCategory();
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-primary text-note flex-none"
                disabled={isMinting}
                onClick={mintCategory}
              >
                {isMinting ? t("Creating…") : t("Create")}
              </button>
              <button
                type="button"
                className="btn btn-ghost text-note flex-none"
                onClick={() => {
                  setNaming(false);
                  setNameError("");
                }}
              >{t("Cancel")}</button>
            </div>
            {nameError ? (
              <p className="text-expense text-meta">{nameError}</p>
            ) : null}
            <p className="text-meta text-muted">{t("Kept in Categories from here on. Give it a tile and a colour there whenever you like.")}</p>
          </div>
        ) : null}

        {offered.length === 0 && !isNaming ? (
          <p className="text-meta text-muted mt-1.5">{t(NO_CATEGORY_NOTE[kind])}</p>
        ) : null}
      </div>

      <div className="field">
        <label htmlFor="tx-wallet">{t("Wallet")}</label>
        <select
          id="tx-wallet"
          name="wallet_id"
          className="input"
          value={wallet.id}
          onChange={(event) => pickWallet(event.target.value)}
        >
          {wallets.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name} · {option.currency}
            </option>
          ))}
        </select>
      </div>

      <StampFields
        idPrefix="tx"
        date={draft.date}
        time={draft.time}
        occurredAt={draft.occurredAt}
        openedAt={openedAt}
        error={fieldErrors.date}
      />

      <div className="field">
        <label htmlFor="tx-note">{t("Note")}</label>
        {/* Required by the backend, which refuses a blank one on save. */}
        <textarea
          id="tx-note"
          name="note"
          className="input"
          rows={3}
          required
          defaultValue={draft.note}
          placeholder={t("Merchant, project or reference")}
        />
        {fieldErrors.note ? (
          <p className="text-expense text-meta mt-1.5">{fieldErrors.note}</p>
        ) : null}
      </div>

      {/* The wallet and category ids are on the selects; every input posts under
          the backend's own tag. A blank id means create. */}
      <input type="hidden" name="id" value={draft.id} readOnly />
      <input type="hidden" name="currency" value={currency} readOnly />
      <input type="hidden" name="type" value={kind} readOnly />

      <p className="text-muted text-note">
        {impactOf(t, kind, category?.name ?? "", budgetWidths)}
      </p>
    </>
  );
}
