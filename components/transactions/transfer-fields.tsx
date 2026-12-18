"use client";

import { useState } from "react";

import { AmountField } from "@/components/transactions/amount-field";
import { StampFields } from "@/components/transactions/stamp-fields";
import { Field, MoneyField } from "@/components/ui/form";
import { currencyPrefix, maskFigure, reshapeFigure } from "@/lib/format";
import { TRANSFER_FIELD, TRANSFER_NOTE_MAX_LENGTH } from "@/lib/transfer-fields";
import type { TransferDraft, WalletChoice } from "@/types/ledger";
import { useT } from "@/lib/i18n/client";

/** Money between two of the account's own wallets: neither earned nor spent. */

function WalletSelect({
  id,
  name,
  label,
  wallets,
  value,
  onChange,
  error,
}: {
  readonly id: string;
  readonly name: string;
  readonly label: string;
  readonly wallets: readonly WalletChoice[];
  readonly value: string;
  readonly onChange: (next: string) => void;
  readonly error?: string;
}) {
  return (
    <Field id={id} label={label} error={error}>
      <select
        id={id}
        name={name}
        className="input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {wallets.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name} · {option.currency}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function TransferFields({
  draft,
  openedAt,
  fieldErrors,
  wallets,
}: {
  readonly draft: TransferDraft;
  readonly openedAt: string;
  readonly fieldErrors: Readonly<Record<string, string>>;
  /** Two or more: the sheet does not offer a transfer below that. */
  readonly wallets: readonly WalletChoice[];
}) {
  const t = useT();
  const [pickedFrom, setPickedFrom] = useState(draft.fromWalletId);
  const [pickedTo, setPickedTo] = useState(draft.toWalletId);
  const [amountOut, setAmountOut] = useState(draft.amountOut);
  const [amountIn, setAmountIn] = useState(draft.amountIn);

  const from = wallets.find((option) => option.id === pickedFrom) ?? wallets[0];
  const others = wallets.filter((option) => option.id !== from.id);
  const to = others.find((option) => option.id === pickedTo) ?? others[0];
  const crossesCurrencies = from.currency !== to.currency;

  /** Settles on a pair, reshaping whichever figure changed currency with it. */
  function choose(nextFrom: WalletChoice, nextTo: WalletChoice) {
    setPickedFrom(nextFrom.id);
    setPickedTo(nextTo.id);
    setAmountOut((figure) => reshapeFigure(figure, nextFrom.currency));
    setAmountIn((figure) => reshapeFigure(figure, nextTo.currency));
  }

  function chooseFrom(id: string) {
    const next = wallets.find((option) => option.id === id) ?? from;
    // Picking the wallet already on the other side means the other way round.
    choose(next, next.id === to.id ? from : to);
  }

  function chooseTo(id: string) {
    choose(from, others.find((option) => option.id === id) ?? to);
  }

  return (
    <>
      <AmountField
        name={TRANSFER_FIELD.amountOut}
        label={crossesCurrencies ? t("Amount sent") : t("Amount")}
        currency={from.currency}
        value={amountOut}
        onChange={setAmountOut}
        error={fieldErrors[TRANSFER_FIELD.amountOut]}
      />

      <WalletSelect
        id="transfer-from"
        name={TRANSFER_FIELD.from}
        label={t("From")}
        wallets={wallets}
        value={from.id}
        onChange={chooseFrom}
        error={fieldErrors[TRANSFER_FIELD.from]}
      />
      <WalletSelect
        id="transfer-to"
        name={TRANSFER_FIELD.to}
        label={t("To")}
        wallets={others}
        value={to.id}
        onChange={chooseTo}
        error={fieldErrors[TRANSFER_FIELD.to]}
      />

      {crossesCurrencies ? (
        <div>
          <MoneyField
            id="transfer-in"
            name={TRANSFER_FIELD.amountIn}
            label={t("Amount that arrived in {name}", { name: to.name })}
            prefix={currencyPrefix(to.currency)}
            value={amountIn}
            onChange={setAmountIn}
            mask={(text) => maskFigure(text, to.currency)}
            placeholder="0"
            error={fieldErrors[TRANSFER_FIELD.amountIn]}
          />
          <p className="text-meta text-muted mt-1.5">{t("The two wallets hold different currencies, and nothing here looks up a rate — copy the figure from the receipt.")}</p>
        </div>
      ) : null}

      <StampFields
        idPrefix="transfer"
        date={draft.date}
        time={draft.time}
        occurredAt={draft.occurredAt}
        openedAt={openedAt}
        error={fieldErrors[TRANSFER_FIELD.date]}
      />

      <Field
        id="transfer-note"
        label={t("Note (optional)")}
        error={fieldErrors[TRANSFER_FIELD.note]}
      >
        <input
          id="transfer-note"
          name={TRANSFER_FIELD.note}
          className="input"
          maxLength={TRANSFER_NOTE_MAX_LENGTH}
          defaultValue={draft.note}
          placeholder={t("Top up")}
        />
      </Field>

      <input type="hidden" name={TRANSFER_FIELD.id} value={draft.id} readOnly />
      <input
        type="hidden"
        name={TRANSFER_FIELD.currencyOut}
        value={from.currency}
        readOnly
      />
      <input
        type="hidden"
        name={TRANSFER_FIELD.currencyIn}
        value={to.currency}
        readOnly
      />

      <p className="text-muted text-note">{t("Moves both balances. It is not income or spending, so no report or budget counts it.")}</p>
    </>
  );
}
