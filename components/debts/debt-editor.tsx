"use client";

import Link from "next/link";
import {
  createContext,
  useActionState,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
  useTransition,
  type ReactNode,
} from "react";

import { useAppChrome } from "@/components/shell/app-chrome";
import { DateField } from "@/components/ui/date-field";
import { Field, MoneyField, SegmentedControl, SelectField } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { SlideOver } from "@/components/ui/slide-over";
import { IDLE_AUTH_STATE, type AuthFormState } from "@/lib/auth/form-state";
import type { DebtCard, DebtDraft, WalletChoice } from "@/lib/data/debts";
import {
  DEBT_COUNTERPARTY_MAX_LENGTH,
  DEBT_FIELD,
  DEBT_NOTE_MAX_LENGTH,
  type DebtDirection,
} from "@/lib/debt-fields";
import {
  addDebtPaymentAction,
  deleteDebtAction,
  deleteDebtPaymentAction,
  loadDebtPaymentsAction,
  saveDebtAction,
  type PaymentHistory,
} from "@/lib/debts/actions";
import { formatFigure, maskFigure } from "@/lib/format";
import { useT } from "@/lib/i18n/client";
import { translateLabels } from "@/lib/i18n/translate";
import { cx } from "@/lib/tone";
import type { CurrencyCode } from "@/types/ledger";

/**
 * The debt editor: one field set behind the "Record a debt" tiles and every
 * card's edit button, plus the sheet that records a payment against one.
 */

const NO_ERRORS: Readonly<Record<string, string>> = {};

type FormAction = (previousState: AuthFormState, formData: FormData) => Promise<AuthFormState>;

type SaveState = {
  readonly formAction: (formData: FormData) => void;
  readonly isSaving: boolean;
  readonly fieldErrors: Readonly<Record<string, string>>;
  readonly error: string;
};

/** The echoed id keeps a rejection on one debt from greeting the next one opened. */
function useDebtAction(action: FormAction, draftId: string, onSaved?: () => void): SaveState {
  const { showToast } = useAppChrome();

  const [state, formAction, isSaving] = useActionState(
    async (previousState: AuthFormState, formData: FormData) => {
      const next = await action(previousState, formData);
      if (next.notice) {
        showToast(next.notice);
        onSaved?.();
      }
      return next;
    },
    IDLE_AUTH_STATE,
  );

  const isCurrent = (state.values[DEBT_FIELD.id] ?? "") === draftId;
  return {
    formAction,
    isSaving,
    fieldErrors: isCurrent ? state.fieldErrors : NO_ERRORS,
    error: isCurrent ? state.error : "",
  };
}

/* ── the sheets ────────────────────────────────────────────────────────── */

type Sheet =
  | { readonly kind: "edit" | "pay"; readonly card: DebtCard }
  | { readonly kind: "new"; readonly direction: DebtDirection };

type EditorApi = {
  readonly edit: (card: DebtCard) => void;
  readonly pay: (card: DebtCard) => void;
  /** Opens the blank sheet; null when there is no wallet for the money to move through. */
  readonly create: ((direction: DebtDirection) => void) | null;
};

const EditorContext = createContext<EditorApi | null>(null);

function useEditor(): EditorApi {
  const context = useContext(EditorContext);
  if (!context) {
    throw new Error("Debt card buttons must be inside <DebtEditorProvider>");
  }
  return context;
}

export function DebtEditorProvider({
  wallets,
  today,
  newDraft,
  children,
}: {
  readonly wallets: readonly WalletChoice[];
  readonly today: string;
  readonly newDraft: DebtDraft | null;
  readonly children: ReactNode;
}) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const close = useCallback(() => setSheet(null), []);
  const canCreate = newDraft !== null;
  const api = useMemo(
    () => ({
      edit: (card: DebtCard) => setSheet({ kind: "edit", card }),
      pay: (card: DebtCard) => setSheet({ kind: "pay", card }),
      create: canCreate ? (direction: DebtDirection) => setSheet({ kind: "new", direction }) : null,
    }),
    [canCreate],
  );

  return (
    <EditorContext.Provider value={api}>
      {children}
      {sheet?.kind === "edit" ? (
        <EditSheet card={sheet.card} wallets={wallets} today={today} onClose={close} />
      ) : null}
      {sheet?.kind === "pay" ? (
        <PaySheet card={sheet.card} wallets={wallets} today={today} onClose={close} />
      ) : null}
      {sheet?.kind === "new" && newDraft ? (
        <NewSheet
          draft={{ ...newDraft, direction: sheet.direction }}
          wallets={wallets}
          today={today}
          onClose={close}
        />
      ) : null}
    </EditorContext.Provider>
  );
}

const DIRECTION_OPTIONS = [
  { value: "payable", label: "I borrowed" },
  { value: "receivable", label: "I lent" },
] as const;

function NewSheet({
  draft,
  wallets,
  today,
  onClose,
}: {
  readonly draft: DebtDraft;
  readonly wallets: readonly WalletChoice[];
  readonly today: string;
  readonly onClose: () => void;
}) {
  const t = useT();
  const formId = useId();
  const save = useDebtAction(saveDebtAction, draft.id, onClose);

  return (
    <SlideOver
      open
      onClose={onClose}
      title={t("Record a debt")}
      subtitle={t("The wallet moves at once. It is not counted as income or spending.")}
      footer={
        <>
          <button type="submit" form={formId} disabled={save.isSaving} className="btn btn-primary flex-1">
            {save.isSaving ? t("Saving…") : t("Record")}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onClose}>{t("Cancel")}</button>
        </>
      }
    >
      <DebtFields formId={formId} save={save} bannerError={save.error} draft={draft} wallets={wallets} today={today} />
    </SlideOver>
  );
}

function EditSheet({
  card,
  wallets,
  today,
  onClose,
}: {
  readonly card: DebtCard;
  readonly wallets: readonly WalletChoice[];
  readonly today: string;
  readonly onClose: () => void;
}) {
  const t = useT();
  const { showToast } = useAppChrome();
  const formId = useId();
  const { draft } = card;
  const save = useDebtAction(saveDebtAction, draft.id, onClose);
  const [removeError, setRemoveError] = useState("");
  const [isRemoving, startRemoving] = useTransition();
  const isBusy = save.isSaving || isRemoving;

  function remove(): void {
    if (!window.confirm(t("Delete the debt with {name}? Its payments go with it, and the wallets move back.", { name: draft.counterparty }))) {
      return;
    }
    startRemoving(async () => {
      const error = await deleteDebtAction(draft.id);
      if (error) {
        setRemoveError(error);
        return;
      }
      showToast(t("Debt with {name} deleted", { name: draft.counterparty }));
      onClose();
    });
  }

  return (
    <SlideOver
      open
      onClose={onClose}
      title={draft.direction === "payable" ? t("Edit money borrowed") : t("Edit money lent")}
      subtitle={t("{name} · {outstanding} left of {amount}", { name: card.counterparty, outstanding: card.outstanding, amount: card.amount })}
      footer={
        <>
          <button type="submit" form={formId} disabled={isBusy} className="btn btn-primary flex-1">
            {save.isSaving ? t("Saving…") : t("Save changes")}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onClose}>{t("Cancel")}</button>
          <button type="button" disabled={isBusy} className="btn btn-ghost text-expense ml-auto" onClick={remove}>
            {isRemoving ? t("Deleting…") : t("Delete debt")}
          </button>
        </>
      }
    >
      <DebtFields
        formId={formId}
        save={save}
        bannerError={removeError || save.error}
        draft={draft}
        wallets={wallets}
        today={today}
      />
      <History debtId={draft.id} direction={draft.direction} />
    </SlideOver>
  );
}

const IDLE_HISTORY: PaymentHistory = { items: [], error: "" };

/** Read when the sheet opens; a payment taken back here moves its wallet back too. */
function History({ debtId, direction }: { readonly debtId: string; readonly direction: DebtDirection }) {
  const t = useT();
  const { showToast } = useAppChrome();
  const [history, setHistory] = useState<PaymentHistory | null>(null);
  const [isWorking, startWork] = useTransition();

  useEffect(() => {
    let isLive = true;
    loadDebtPaymentsAction(debtId).then((loaded) => {
      if (isLive) {
        setHistory(loaded);
      }
    });
    return () => {
      isLive = false;
    };
  }, [debtId]);

  function takeBack(id: string, amount: string): void {
    if (!window.confirm(t("Remove the {amount} payment from this debt?", { amount }))) {
      return;
    }
    startWork(async () => {
      const error = await deleteDebtPaymentAction(debtId, id);
      if (error) {
        setHistory((current) => ({ ...(current ?? IDLE_HISTORY), error }));
        return;
      }
      showToast(t("{amount} payment removed", { amount }));
      setHistory(await loadDebtPaymentsAction(debtId));
    });
  }

  return (
    <section className="mt-6" aria-labelledby={`${debtId}-history`}>
      <h3 id={`${debtId}-history`} className="text-muted text-[10.5px] font-semibold tracking-[0.12em] uppercase">
        {t("Payments")}
      </h3>
      {history === null ? <p className="text-meta text-muted mt-2">{t("Reading…")}</p> : null}
      <Banner message={history?.error ?? ""} />
      {history?.items.length === 0 && !history.error ? (
        <p className="text-meta text-muted mt-2">{t("No payments yet.")}</p>
      ) : null}
      <ul className="mt-2 flex flex-col gap-1.5">
        {history?.items.map((item) => (
          <li key={item.id} className="inset flex items-center gap-3 px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className={cx("text-note font-semibold tabular-nums", direction === "payable" ? "text-expense" : "text-income")}>
                {item.amount}
              </p>
              <p className="text-meta text-muted truncate">
                {[item.date, item.wallet, item.note].filter(Boolean).join(" · ")}
              </p>
            </div>
            <button
              type="button"
              disabled={isWorking}
              className="btn btn-icon btn-row btn-remove"
              aria-label={t("Remove the {amount} payment from {date}", { amount: item.amount, date: item.date })}
              onClick={() => takeBack(item.id, item.amount)}
            >
              <Icon name="x" size={14} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A payment can go through any wallet in the debt's own currency. */
function PaySheet({
  card,
  wallets,
  today,
  onClose,
}: {
  readonly card: DebtCard;
  readonly wallets: readonly WalletChoice[];
  readonly today: string;
  readonly onClose: () => void;
}) {
  const t = useT();
  const formId = useId();
  const { draft } = card;
  const save = useDebtAction(addDebtPaymentAction, draft.id, onClose);
  const choices = wallets.filter((wallet) => wallet.currency === card.currency);
  const [walletId, setWalletId] = useState(
    choices.some((wallet) => wallet.value === draft.walletId) ? draft.walletId : (choices[0]?.value ?? draft.walletId),
  );
  const [amount, setAmount] = useState("");
  const [on, setOn] = useState(today);
  const [note, setNote] = useState("");
  const isPayable = card.direction === "payable";

  return (
    <SlideOver
      open
      onClose={onClose}
      title={isPayable ? t("Record a repayment") : t("Record money received")}
      subtitle={t("{name} · {outstanding} left of {amount}", { name: card.counterparty, outstanding: card.outstanding, amount: card.amount })}
      footer={
        <>
          <button type="submit" form={formId} disabled={save.isSaving} className="btn btn-primary flex-1">
            {save.isSaving ? t("Saving…") : t("Save")}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onClose}>{t("Cancel")}</button>
        </>
      }
    >
      <form id={formId} action={save.formAction} className="flex flex-col gap-3">
        <input type="hidden" name={DEBT_FIELD.id} value={draft.id} readOnly />
        <input type="hidden" name={DEBT_FIELD.currency} value={card.currency} readOnly />
        <Banner message={save.error} />

        <p className="text-meta text-muted">
          {isPayable
            ? t("The amount leaves the wallet you pick. Part of what is left is fine.")
            : t("The amount arrives in the wallet you pick. Part of what is left is fine.")}
        </p>

        <AmountField
          id={`${formId}-amount`}
          name={DEBT_FIELD.amount}
          label={t("Amount")}
          currency={card.currency}
          value={amount}
          onChange={setAmount}
          error={save.fieldErrors[DEBT_FIELD.amount]}
        />
        <button
          type="button"
          className="btn btn-ghost text-note self-start"
          onClick={() => setAmount(formatFigure(card.outstandingAmount, card.currency))}
        >
          {t("Pay all that is left ({outstanding})", { outstanding: card.outstanding })}
        </button>

        <SelectField
          id={`${formId}-wallet`}
          name={DEBT_FIELD.wallet}
          label={isPayable ? t("Paid from") : t("Received into")}
          options={choices}
          value={walletId}
          onChange={setWalletId}
          error={save.fieldErrors[DEBT_FIELD.wallet]}
        />

        <DateField
          id={`${formId}-on`}
          name={DEBT_FIELD.paidOn}
          label={t("Date")}
          value={on}
          onChange={setOn}
          max={today}
          error={save.fieldErrors[DEBT_FIELD.paidOn]}
        />

        <InputField
          id={`${formId}-note`}
          name={DEBT_FIELD.note}
          label={t("Note (optional)")}
          value={note}
          onChange={setNote}
          maxLength={DEBT_NOTE_MAX_LENGTH}
          placeholder={t("First instalment")}
        />
      </form>
    </SlideOver>
  );
}

export function DebtCardActions({
  card,
  className = "mt-4",
}: {
  readonly card: DebtCard;
  readonly className?: string;
}) {
  const t = useT();
  const { edit, pay } = useEditor();

  return (
    <div className={cx("flex flex-wrap gap-2", className)}>
      {card.isSettled ? null : (
        <button type="button" className="btn btn-primary text-[13px]" onClick={() => pay(card)}>
          {card.direction === "payable" ? t("Record repayment") : t("Record money received")}
        </button>
      )}
      <button
        type="button"
        className="btn btn-icon btn-row"
        aria-label={t("Edit the debt with {name}", { name: card.counterparty })}
        onClick={() => edit(card)}
      >
        <Icon name="pencil" size={14} />
      </button>
    </div>
  );
}

const WALLETS_PATH = "/wallets";

/** The last tile of each grid; with no wallet yet it leads to where one is made. */
export function AddDebtCard({ direction }: { readonly direction: DebtDirection }) {
  const t = useT();
  const { create } = useEditor();

  if (create === null) {
    return (
      <Link href={WALLETS_PATH} className="add-tile">
        <Icon name="plus" size={22} />
        <span>
          {t("Add a wallet first — the money moves through one.")}{" "}
          <span className="text-text underline">{t("Open wallets")}</span>
        </span>
      </Link>
    );
  }

  return (
    <button type="button" className="add-tile" onClick={() => create(direction)}>
      <Icon name="plus" size={22} />
      {direction === "payable" ? t("Record money borrowed") : t("Record money lent")}
    </button>
  );
}

/* ── the fields ────────────────────────────────────────────────────────── */

function DebtFields({
  formId,
  save,
  bannerError,
  draft,
  wallets,
  today,
}: {
  readonly formId: string;
  readonly save: SaveState;
  readonly bannerError: string;
  readonly draft: DebtDraft;
  readonly wallets: readonly WalletChoice[];
  readonly today: string;
}) {
  const t = useT();
  const isEdit = draft.id !== "";
  const { fieldErrors } = save;

  // Controlled, so a rejected save keeps what was typed.
  const [direction, setDirection] = useState<DebtDirection>(draft.direction);
  const [counterparty, setCounterparty] = useState(draft.counterparty);
  const [walletId, setWalletId] = useState(draft.walletId);
  const [amount, setAmount] = useState(draft.amount);
  const [occurredOn, setOccurredOn] = useState(draft.occurredOn);
  const [dueDate, setDueDate] = useState(draft.dueDate);
  const [note, setNote] = useState(draft.note);

  const currency = wallets.find((wallet) => wallet.value === walletId)?.currency ?? draft.currency;
  const isPayable = direction === "payable";

  return (
    <form
      id={formId}
      action={save.formAction}
      className="flex flex-col gap-3"
      onChange={(event) => {
        const target = event.target;
        if (target instanceof HTMLInputElement && target.name === DEBT_FIELD.direction && target.checked) {
          setDirection(target.value === "receivable" ? "receivable" : "payable");
        }
      }}
    >
      <input type="hidden" name={DEBT_FIELD.id} value={draft.id} readOnly />
      <input type="hidden" name={DEBT_FIELD.currency} value={currency} readOnly />
      <input type="hidden" name="occurred_at" value={draft.occurredAt} readOnly />

      <Banner message={bannerError} />

      {isEdit ? null : (
        <SegmentedControl
          name={DEBT_FIELD.direction}
          options={translateLabels(t, DIRECTION_OPTIONS)}
          defaultValue={draft.direction}
          fill
        />
      )}

      <InputField
        id={`${formId}-counterparty`}
        name={DEBT_FIELD.counterparty}
        label={isPayable ? t("Borrowed from") : t("Lent to")}
        value={counterparty}
        onChange={setCounterparty}
        maxLength={DEBT_COUNTERPARTY_MAX_LENGTH}
        placeholder={t("Name of the person or place")}
        required
        error={fieldErrors[DEBT_FIELD.counterparty]}
      />

      <AmountField
        id={`${formId}-amount`}
        name={DEBT_FIELD.amount}
        label={t("Amount")}
        currency={currency}
        value={amount}
        onChange={setAmount}
        error={fieldErrors[DEBT_FIELD.amount]}
      />

      <SelectField
        id={`${formId}-wallet`}
        name={DEBT_FIELD.wallet}
        label={isPayable ? t("Money arrived in") : t("Money left from")}
        options={wallets}
        value={walletId}
        onChange={setWalletId}
        error={fieldErrors[DEBT_FIELD.wallet]}
      />

      <DateField
        id={`${formId}-on`}
        name={DEBT_FIELD.occurredOn}
        label={isPayable ? t("Borrowed on") : t("Lent on")}
        value={occurredOn}
        onChange={setOccurredOn}
        max={today}
        error={fieldErrors[DEBT_FIELD.occurredOn] ?? fieldErrors.occurred_at}
      />

      <DateField
        id={`${formId}-due`}
        name={DEBT_FIELD.dueDate}
        label={t("Due date (optional)")}
        value={dueDate}
        onChange={setDueDate}
        error={fieldErrors[DEBT_FIELD.dueDate]}
      />

      <InputField
        id={`${formId}-note`}
        name={DEBT_FIELD.note}
        label={t("Note (optional)")}
        value={note}
        onChange={setNote}
        maxLength={DEBT_NOTE_MAX_LENGTH}
        placeholder={t("What it was for")}
        error={fieldErrors[DEBT_FIELD.note]}
      />

      <p className="text-meta text-muted">
        {t("A day before the wallet's balance was last stated is already inside that balance, so the wallet is left as it is.")}
      </p>
    </form>
  );
}

function Banner({ message }: { readonly message: string }) {
  return message ? (
    <p className="text-expense text-note" role="alert">
      {message}
    </p>
  ) : null;
}

function InputField({
  id,
  name,
  label,
  value,
  onChange,
  placeholder,
  maxLength,
  required = false,
  error,
}: {
  readonly id: string;
  readonly name: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (next: string) => void;
  readonly placeholder?: string;
  readonly maxLength?: number;
  readonly required?: boolean;
  readonly error?: string;
}) {
  return (
    <Field id={id} label={label} error={error}>
      <input
        className={cx("input", error && "input-invalid")}
        id={id}
        name={name}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        required={required}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
    </Field>
  );
}

function AmountField({
  id,
  name,
  label,
  currency,
  value,
  onChange,
  error,
}: {
  readonly id: string;
  readonly name: string;
  readonly label: string;
  readonly currency: CurrencyCode;
  readonly value: string;
  readonly onChange: (next: string) => void;
  readonly error?: string;
}) {
  return (
    <MoneyField
      id={id}
      name={name}
      label={label}
      prefix={currency}
      value={value}
      onChange={onChange}
      mask={(text) => maskFigure(text, currency)}
      placeholder="1.000.000"
      error={error}
    />
  );
}
