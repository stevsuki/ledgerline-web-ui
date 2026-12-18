"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";

import { FormBanner } from "@/components/auth/form-feedback";
import {
  useAppChrome,
  type LedgerSheetTarget,
} from "@/components/shell/app-chrome";
import { EntryFields } from "@/components/transactions/entry-fields";
import { TransferFields } from "@/components/transactions/transfer-fields";
import { SlideOver } from "@/components/ui/slide-over";
import { useFormSave } from "@/components/ui/use-form-save";
import { formatDayHeading, isoDayOf } from "@/lib/dates";
import {
  deleteTransactionAction,
  saveTransactionAction,
} from "@/lib/transactions/actions";
import { deleteTransferAction, saveTransferAction } from "@/lib/transfers/actions";
import type {
  CategoryChoice,
  CategoryKind,
  FrequentEntry,
  TransactionDraft,
  TransferDraft,
  WalletChoice,
} from "@/types/ledger";
import type { Translate } from "@/lib/i18n/translate";
import { useT } from "@/lib/i18n/client";

/** The one sheet that records and corrects: money in, money out, money moved. */

type SheetMode = CategoryKind | "transfer";

const MODES: readonly { readonly value: SheetMode; readonly label: string }[] = [
  { value: "expense", label: "Expense" },
  { value: "income", label: "Income" },
  { value: "transfer", label: "Transfer" },
];

/** What the sheet calls the record it is open on. */
const ENTRY_WORDS = {
  add: "Add transaction",
  edit: "Edit transaction",
  save: "Save transaction",
  remove: "Remove entry",
} as const;

const TRANSFER_WORDS = {
  add: "Add transfer",
  edit: "Edit transfer",
  save: "Save transfer",
  remove: "Remove transfer",
} as const;

/** A transfer needs somewhere to leave and somewhere to arrive. */
const MIN_TRANSFER_WALLETS = 2;

const BLANK_ENTRY: TransactionDraft = {
  id: "",
  categoryId: "",
  walletId: "",
  type: "expense",
  amount: "",
  currency: "IDR",
  name: "",
  note: "",
  date: "",
  time: "",
  occurredAt: "",
};

const BLANK_TRANSFER: TransferDraft = {
  id: "",
  fromWalletId: "",
  toWalletId: "",
  amountOut: "",
  amountIn: "",
  note: "",
  date: "",
  time: "",
  occurredAt: "",
};

type SheetProps = {
  readonly categories: readonly CategoryChoice[];
  readonly wallets: readonly WalletChoice[];
  /** What this account logs again and again, offered on a blank form. */
  readonly frequent: readonly FrequentEntry[];
  /** Category name → how full that budget is, for the impact line. */
  readonly budgetWidths: Readonly<Record<string, string>>;
};

/** Mounted per opening, so nothing typed or refused last time is still in it. */
export function TransactionSlideOver(props: SheetProps) {
  const { sheet } = useAppChrome();
  if (!sheet) {
    return null;
  }
  return props.wallets.length === 0 ? (
    <NoWalletSheet />
  ) : (
    <LedgerSheet target={sheet} {...props} />
  );
}

/**
 * Nothing can be recorded without somewhere to record it against, and an empty
 * wallet select is a dead end that explains none of that. The sheet still opens
 * — the answer is one step away, so it is offered here.
 */
function NoWalletSheet() {
  const t = useT();
  const { closeSheet } = useAppChrome();

  return (
    <SlideOver
      open
      onClose={closeSheet}
      title={t("Add transaction")}
      subtitle={t("One thing first")}
      footer={
        <>
          <Link
            data-autofocus
            href="/wallets"
            className="btn btn-primary flex-1"
            onClick={closeSheet}
          >{t("Create a wallet")}</Link>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={closeSheet}
          >{t("Cancel")}</button>
        </>
      }
    >
      <p className="text-muted text-[13px]">{t("Every transaction is paid out of a wallet, and this workspace has none yet. Add one — cash, a bank account, an e-wallet — and this sheet is ready to use.")}</p>
    </SlideOver>
  );
}

function openingMode(target: LedgerSheetTarget): SheetMode {
  return target.kind === "transfer" ? "transfer" : (target.draft?.type ?? "expense");
}

function saveLabel(t: Translate, isEdit: boolean, isPending: boolean, save: string): string {
  if (isPending) {
    return t("Saving…");
  }
  return isEdit ? t("Save changes") : t(save);
}

/** What the confirm dialog calls the record it is about to remove. */
function removalLabel(t: Translate, target: LedgerSheetTarget): string {
  return target.kind === "entry" && target.draft?.name
    ? target.draft.name
    : t(target.kind === "transfer" ? "this transfer" : "this transaction");
}

function LedgerSheet({
  target,
  categories,
  wallets,
  frequent,
  budgetWidths,
}: SheetProps & { readonly target: LedgerSheetTarget }) {
  const t = useT();
  const { closeSheet, showToast } = useAppChrome();
  const formId = useId();
  const [openedAt] = useState(() => new Date().toISOString());
  const [mode, setMode] = useState<SheetMode>(() => openingMode(target));
  const [entry, setEntry] = useState<TransactionDraft>(
    target.kind === "entry" ? (target.draft ?? BLANK_ENTRY) : BLANK_ENTRY,
  );
  const [pickedId, setPickedId] = useState("");
  const [removeError, setRemoveError] = useState("");
  const [isRemoving, startRemoving] = useTransition();

  const isTransfer = mode === "transfer";
  const words = isTransfer ? TRANSFER_WORDS : ENTRY_WORDS;
  const recordId = target.draft?.id ?? "";
  const isEdit = recordId !== "";

  const { state, isSaving, submit, clear } = useFormSave(
    isTransfer ? saveTransferAction : saveTransactionAction,
    (notice) => {
      closeSheet();
      showToast(notice);
    },
  );
  const isBusy = isSaving || isRemoving;
  const lacksSecondWallet = isTransfer && wallets.length < MIN_TRANSFER_WALLETS;

  function chooseMode(next: SheetMode) {
    setMode(next);
    clear();
  }

  function logAgain(choice: FrequentEntry) {
    setEntry(choice.draft);
    setPickedId(choice.id);
    chooseMode(choice.draft.type);
  }

  /** The sheet stays open until the delete answers, so a refusal has somewhere to show. */
  function remove() {
    if (!window.confirm(t("Remove {target} from this ledger?", { target: removalLabel(t, target) }))) {
      return;
    }

    startRemoving(async () => {
      const error = isTransfer
        ? await deleteTransferAction(recordId)
        : await deleteTransactionAction(recordId);
      if (error) {
        setRemoveError(error);
        return;
      }
      closeSheet();
      showToast(isTransfer ? t("Transfer removed") : t("Transaction removed"));
    });
  }

  const recordedOn = target.draft?.date || isoDayOf(openedAt);
  const bannerError = removeError || state.error;
  // A correction stays what it is: an entry has a category and a transfer has a
  // second wallet, so neither can simply become the other.
  const modes = isEdit ? MODES.filter((option) => option.value !== "transfer") : MODES;

  return (
    <SlideOver
      open
      onClose={closeSheet}
      title={t(isEdit ? words.edit : words.add)}
      subtitle={
        isEdit
          ? t("Recorded {day}", { day: formatDayHeading(t, recordedOn) })
          : formatDayHeading(t, recordedOn)
      }
      footer={
        <>
          <button
            type="submit"
            form={formId}
            disabled={isBusy || lacksSecondWallet}
            className="btn btn-primary flex-1"
          >
            {saveLabel(t, isEdit, isSaving, words.save)}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={closeSheet}
          >{t("Cancel")}</button>
          {isEdit ? (
            <button
              type="button"
              disabled={isBusy}
              className="btn btn-ghost text-expense ml-auto"
              onClick={remove}
            >
              {isRemoving ? t("Removing…") : t(words.remove)}
            </button>
          ) : null}
        </>
      }
    >
      {bannerError ? <FormBanner tone="error" message={bannerError} /> : null}

      {isEdit && isTransfer ? null : (
        <div className="seg w-full" role="group" aria-label={t("Transaction type")}>
          {modes.map((option) => (
            <label key={option.value} className="seg-opt flex-1 justify-center">
              <input
                type="radio"
                name="tx-kind"
                value={option.value}
                checked={mode === option.value}
                onChange={() => chooseMode(option.value)}
              />
              {t(option.label)}
            </label>
          ))}
        </div>
      )}

      {target.draft === null && !isTransfer && frequent.length > 0 ? (
        <FrequentEntries
          entries={frequent}
          pickedId={pickedId}
          onPick={logAgain}
        />
      ) : null}

      <form id={formId} onSubmit={submit} className="flex flex-col gap-4">
        {lacksSecondWallet ? (
          <p className="text-muted text-[13px]">{t("A transfer runs between two wallets, and there is only one so far.")}{" "}
            <Link href="/wallets" className="text-accent" onClick={closeSheet}>{t("Add another")}</Link>{" "}{t("to move money between them.")}</p>
        ) : null}

        {isTransfer && !lacksSecondWallet ? (
          <TransferFields
            draft={target.kind === "transfer" ? (target.draft ?? BLANK_TRANSFER) : BLANK_TRANSFER}
            openedAt={openedAt}
            fieldErrors={state.fieldErrors}
            wallets={wallets}
          />
        ) : null}

        {mode === "transfer" ? null : (
          // Keyed on the shortcut, so picking one refills every field.
          <EntryFields
            key={pickedId}
            kind={mode}
            draft={entry}
            openedAt={openedAt}
            fieldErrors={state.fieldErrors}
            categories={categories}
            wallets={wallets}
            budgetWidths={budgetWidths}
          />
        )}
      </form>
    </SlideOver>
  );
}

/** The entries this account keeps making, each one tap from a filled-in form. */
function FrequentEntries({
  entries,
  pickedId,
  onPick,
}: {
  readonly entries: readonly FrequentEntry[];
  readonly pickedId: string;
  readonly onPick: (entry: FrequentEntry) => void;
}) {
  const t = useT();
  return (
    <div>
      <span className="panel-kicker">{t("Log again")}</span>
      <div className="mt-2 flex flex-wrap gap-2">
        {entries.map((entry) => (
          <button
            key={entry.id}
            type="button"
            title={entry.meta}
            aria-pressed={entry.id === pickedId}
            className="btn btn-secondary text-note aria-pressed:border-accent max-w-full"
            onClick={() => onPick(entry)}
          >
            <span className="truncate">{entry.name}</span>
            <span className="text-muted flex-none tabular-nums">
              {entry.amount}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
