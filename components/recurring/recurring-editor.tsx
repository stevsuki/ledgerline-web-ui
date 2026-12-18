"use client";

import Link from "next/link";
import {
  createContext,
  useActionState,
  useCallback,
  useContext,
  useId,
  useMemo,
  useState,
  useTransition,
  type ReactNode,
} from "react";

import { useAppChrome } from "@/components/shell/app-chrome";
import { DateField } from "@/components/ui/date-field";
import {
  Field,
  MoneyField,
  SelectField,
  ToggleRow,
} from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { SlideOver } from "@/components/ui/slide-over";
import { IDLE_AUTH_STATE, type AuthFormState } from "@/lib/auth/form-state";
import type {
  CategoryChoice,
  RecurringDraft,
  RecurringRow,
  WalletChoice,
} from "@/lib/data/recurring-list";
import {
  confirmRecurringAction,
  deleteRecurringAction,
  saveRecurringAction,
} from "@/lib/recurring/actions";
import {
  FREQUENCY_OPTIONS,
  RECORD_MODES,
  RECORD_MODE_LABEL,
  RECORD_MODE_NOTE,
  RECURRING_FIELD,
  RECURRING_NAME_MAX_LENGTH,
  RECURRING_NOTE_MAX_LENGTH,
  type RecordMode,
} from "@/lib/recurring-fields";
import { maskFigure } from "@/lib/format";
import { cx } from "@/lib/tone";
import type { CurrencyCode } from "@/types/ledger";
import { useT } from "@/lib/i18n/client";
import { translateLabels } from "@/lib/i18n/translate";

/**
 * The recurring editor: one field set behind the "New recurring item" panel and
 * every row's pencil, plus the sheet that confirms a payment by hand.
 */

const NO_ERRORS: Readonly<Record<string, string>> = {};

type FormAction = (
  previousState: AuthFormState,
  formData: FormData,
) => Promise<AuthFormState>;

type SaveState = {
  readonly formAction: (formData: FormData) => void;
  readonly isSaving: boolean;
  readonly fieldErrors: Readonly<Record<string, string>>;
  readonly error: string;
};

/** The echoed id keeps a rejection on one item from greeting the next one opened. */
function useRecurringAction(
  action: FormAction,
  draftId: string,
  onSaved?: () => void,
): SaveState {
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

  const isCurrent = (state.values[RECURRING_FIELD.id] ?? "") === draftId;

  return {
    formAction,
    isSaving,
    fieldErrors: isCurrent ? state.fieldErrors : NO_ERRORS,
    error: isCurrent ? state.error : "",
  };
}

/* ── the sheets ────────────────────────────────────────────────────────── */

type Sheet =
  | { readonly kind: "edit" | "confirm"; readonly row: RecurringRow }
  | { readonly kind: "new" };

type Choices = {
  readonly wallets: readonly WalletChoice[];
  readonly categories: readonly CategoryChoice[];
};

type EditorApi = {
  readonly edit: (row: RecurringRow) => void;
  readonly confirm: (row: RecurringRow) => void;
  /** Opens the blank sheet; null when there is no wallet to pay from. */
  readonly create: (() => void) | null;
};

const EditorContext = createContext<EditorApi | null>(null);

function useEditor(): EditorApi {
  const context = useContext(EditorContext);
  if (!context) {
    throw new Error(
      "Recurring row buttons must be inside <RecurringEditorProvider>",
    );
  }
  return context;
}

export function RecurringEditorProvider({
  wallets,
  categories,
  today,
  newDraft,
  children,
}: Choices & {
  readonly today: string;
  /** The blank item; null when there is no wallet to pay it from. */
  readonly newDraft: RecurringDraft | null;
  readonly children: ReactNode;
}) {
  const [sheet, setSheet] = useState<Sheet | null>(null);

  const close = useCallback(() => setSheet(null), []);
  const canCreate = newDraft !== null;
  const api = useMemo(
    () => ({
      edit: (row: RecurringRow) => setSheet({ kind: "edit", row }),
      confirm: (row: RecurringRow) => setSheet({ kind: "confirm", row }),
      create: canCreate ? () => setSheet({ kind: "new" }) : null,
    }),
    [canCreate],
  );

  return (
    <EditorContext.Provider value={api}>
      {children}
      {sheet?.kind === "edit" ? (
        <EditSheet
          row={sheet.row}
          wallets={wallets}
          categories={categories}
          onClose={close}
        />
      ) : null}
      {sheet?.kind === "confirm" ? (
        <ConfirmSheet row={sheet.row} today={today} onClose={close} />
      ) : null}
      {sheet?.kind === "new" && newDraft ? (
        <NewSheet
          draft={newDraft}
          wallets={wallets}
          categories={categories}
          onClose={close}
        />
      ) : null}
    </EditorContext.Provider>
  );
}

function EditSheet({
  row,
  wallets,
  categories,
  onClose,
}: Choices & {
  readonly row: RecurringRow;
  readonly onClose: () => void;
}) {
  const t = useT();
  const { showToast } = useAppChrome();
  const formId = useId();
  const { draft } = row;
  const save = useRecurringAction(saveRecurringAction, draft.id, onClose);
  const [removeError, setRemoveError] = useState("");
  const [isRemoving, startRemoving] = useTransition();

  const isBusy = save.isSaving || isRemoving;

  function remove(): void {
    if (!window.confirm(t("Remove {name} from the schedule?", { name: draft.name }))) {
      return;
    }

    startRemoving(async () => {
      const error = await deleteRecurringAction(draft.id);
      if (error) {
        setRemoveError(error);
        return;
      }
      showToast(t("{name} removed", { name: draft.name }));
      onClose();
    });
  }

  return (
    <SlideOver
      open
      onClose={onClose}
      title={t("Edit recurring item")}
      subtitle={`${row.name} · ${row.amount} · ${row.frequency}`}
      footer={
        <>
          <button
            type="submit"
            form={formId}
            disabled={isBusy}
            className="btn btn-primary flex-1"
          >
            {save.isSaving ? t("Saving…") : t("Save changes")}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onClose}>{t("Cancel")}</button>
          <button
            type="button"
            disabled={isBusy}
            className="btn btn-ghost text-expense ml-auto"
            onClick={remove}
          >
            {isRemoving ? t("Removing…") : t("Remove item")}
          </button>
        </>
      }
    >
      <RecurringFields
        formId={formId}
        save={save}
        bannerError={removeError || save.error}
        draft={draft}
        wallets={wallets}
        categories={categories}
      />
    </SlideOver>
  );
}

/** Nothing is recorded until this sheet is submitted: the payment is confirmed by hand. */
function ConfirmSheet({
  row,
  today,
  onClose,
}: {
  readonly row: RecurringRow;
  readonly today: string;
  readonly onClose: () => void;
}) {
  const t = useT();
  const formId = useId();
  const { draft } = row;
  const save = useRecurringAction(confirmRecurringAction, draft.id, onClose);
  const [amount, setAmount] = useState(draft.amount);
  const [paidOn, setPaidOn] = useState(today);
  const [note, setNote] = useState("");

  return (
    <SlideOver
      open
      onClose={onClose}
      title={t("Record payment")}
      subtitle={`${row.name} · ${row.dueLabel}`}
      footer={
        <>
          <button
            type="submit"
            form={formId}
            disabled={save.isSaving}
            className="btn btn-primary flex-1"
          >
            {save.isSaving ? t("Recording…") : t("Record payment")}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onClose}>{t("Cancel")}</button>
        </>
      }
    >
      <form
        id={formId}
        action={save.formAction}
        className="flex flex-col gap-3"
      >
        <input
          type="hidden"
          name={RECURRING_FIELD.id}
          value={draft.id}
          readOnly
        />
        <input
          type="hidden"
          name={RECURRING_FIELD.currency}
          value={draft.currency}
          readOnly
        />

        <Banner message={save.error} />

        <p className="text-meta text-muted">{t("Saves an expense from {wallet} and moves the next due date on by one {frequency} step.", { wallet: row.wallet, frequency: row.frequency.toLowerCase() })}</p>

        <AmountField
          id={`${formId}-amount`}
          currency={draft.currency}
          value={amount}
          onChange={setAmount}
          error={save.fieldErrors[RECURRING_FIELD.amount]}
        />

        <DateField
          id={`${formId}-paid-on`}
          name={RECURRING_FIELD.paidOn}
          label={t("Paid on")}
          value={paidOn}
          onChange={setPaidOn}
          error={save.fieldErrors[RECURRING_FIELD.paidOn]}
        />

        <InputField
          id={`${formId}-note`}
          name={RECURRING_FIELD.note}
          label={t("Note (optional)")}
          value={note}
          onChange={setNote}
          maxLength={RECURRING_NOTE_MAX_LENGTH}
          placeholder={t("Recurring payment")}
          error={save.fieldErrors[RECURRING_FIELD.note]}
        />
      </form>
    </SlideOver>
  );
}

const ROW_BUTTON = "btn btn-icon size-[30px]";
const ROW_BUTTON_QUIET = "btn-row";

export function RecurringEditButton({ row }: { readonly row: RecurringRow }) {
  const t = useT();
  const { edit } = useEditor();

  return (
    <button
      type="button"
      className={cx(ROW_BUTTON, ROW_BUTTON_QUIET)}
      aria-label={t("Edit {name}", { name: row.name })}
      onClick={() => edit(row)}
    >
      <Icon name="pencil" size={14} />
    </button>
  );
}

export function RecurringConfirmButton({ row }: { readonly row: RecurringRow }) {
  const t = useT();
  const { confirm } = useEditor();

  return (
    <button
      type="button"
      className={cx(
        ROW_BUTTON,
        row.needsAction ? "btn-primary" : ROW_BUTTON_QUIET,
      )}
      aria-label={t("Record a payment for {name}", { name: row.name })}
      title={t("Record payment")}
      onClick={() => confirm(row)}
    >
      <Icon name="check" size={14} />
    </button>
  );
}

/* ── adding one ────────────────────────────────────────────────────────── */

const WALLETS_PATH = "/wallets";

function NewSheet({
  draft,
  wallets,
  categories,
  onClose,
}: Choices & {
  readonly draft: RecurringDraft;
  readonly onClose: () => void;
}) {
  const t = useT();
  const formId = useId();
  const save = useRecurringAction(saveRecurringAction, draft.id, onClose);

  return (
    <SlideOver
      open
      onClose={onClose}
      title={t("New recurring item")}
      subtitle={t("A bill or subscription that comes round again.")}
      footer={
        <>
          <button
            type="submit"
            form={formId}
            disabled={save.isSaving}
            className="btn btn-primary flex-1"
          >
            {save.isSaving ? t("Saving…") : t("Schedule item")}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onClose}>{t("Cancel")}</button>
        </>
      }
    >
      <RecurringFields
        formId={formId}
        save={save}
        bannerError={save.error}
        draft={draft}
        wallets={wallets}
        categories={categories}
      />
    </SlideOver>
  );
}

/**
 * The list header's way in. An item is paid from a wallet, so with none the
 * button leads to where one is made instead, saying why.
 */
export function AddRecurringButton({
  emptyNote,
}: {
  readonly emptyNote: string;
}) {
  const t = useT();
  const { create } = useEditor();

  if (create === null) {
    return (
      <Link
        href={WALLETS_PATH}
        className="btn btn-secondary text-note"
        title={emptyNote}
      >{t("Add a wallet first")}</Link>
    );
  }

  return (
    <button type="button" className="btn btn-primary gap-1.5" onClick={create}>
      <Icon name="plus" size={15} />{t("New item")}</button>
  );
}

/* ── the fields ────────────────────────────────────────────────────────── */

function RecurringFields({
  formId,
  save,
  bannerError,
  draft,
  wallets,
  categories,
}: Choices & {
  readonly formId: string;
  readonly save: SaveState;
  readonly bannerError: string;
  readonly draft: RecurringDraft;
}) {
  const t = useT();
  const isEdit = draft.id !== "";
  const { fieldErrors } = save;

  // Controlled, so a rejected save keeps what was typed.
  const [name, setName] = useState(draft.name);
  const [amount, setAmount] = useState(draft.amount);
  const [frequency, setFrequency] = useState<string>(draft.frequency);
  const [nextDueDate, setNextDueDate] = useState(draft.nextDueDate);
  const [walletId, setWalletId] = useState(draft.walletId);
  const [categoryId, setCategoryId] = useState(draft.categoryId);
  const [recordMode, setRecordMode] = useState(draft.recordMode);

  const currency =
    wallets.find((wallet) => wallet.value === walletId)?.currency ??
    draft.currency;

  return (
    <form id={formId} action={save.formAction} className="flex flex-col gap-3">
      <input type="hidden" name={RECURRING_FIELD.id} value={draft.id} readOnly />
      <input
        type="hidden"
        name={RECURRING_FIELD.currency}
        value={currency}
        readOnly
      />

      <Banner message={bannerError} />

      <InputField
        id={`${formId}-name`}
        name={RECURRING_FIELD.name}
        label={t("Name")}
        value={name}
        onChange={setName}
        maxLength={RECURRING_NAME_MAX_LENGTH}
        placeholder={t("Internet bill")}
        required
        error={fieldErrors[RECURRING_FIELD.name]}
      />

      <SelectField
        id={`${formId}-wallet`}
        name={RECURRING_FIELD.wallet}
        label={t("Paid from")}
        options={wallets}
        value={walletId}
        onChange={setWalletId}
        error={fieldErrors[RECURRING_FIELD.wallet]}
      />

      <AmountField
        id={`${formId}-amount`}
        currency={currency}
        value={amount}
        onChange={setAmount}
        error={fieldErrors[RECURRING_FIELD.amount]}
      />

      <SelectField
        id={`${formId}-category`}
        name={RECURRING_FIELD.category}
        label={t("Category")}
        options={categories}
        value={categoryId}
        onChange={setCategoryId}
        error={fieldErrors[RECURRING_FIELD.category]}
      />

      <SelectField
        id={`${formId}-frequency`}
        name={RECURRING_FIELD.frequency}
        label={t("Frequency")}
        options={translateLabels(t, FREQUENCY_OPTIONS)}
        value={frequency}
        onChange={setFrequency}
        error={fieldErrors[RECURRING_FIELD.frequency]}
      />

      <DateField
        id={`${formId}-due`}
        name={RECURRING_FIELD.nextDueDate}
        label={t("Next due")}
        value={nextDueDate}
        onChange={setNextDueDate}
        required
        error={fieldErrors[RECURRING_FIELD.nextDueDate]}
      />

      <RecordModeField
        id={`${formId}-record-mode`}
        value={recordMode}
        onChange={setRecordMode}
      />

      {isEdit ? (
        <ToggleRow
          id={`${formId}-paused`}
          name={RECURRING_FIELD.isPaused}
          label={t("Paused")}
          defaultChecked={draft.isPaused}
        />
      ) : null}
    </form>
  );
}

/** Whether a payment waits to be confirmed or records itself when it falls due. */
function RecordModeField({
  id,
  value,
  onChange,
}: {
  readonly id: string;
  readonly value: RecordMode;
  readonly onChange: (next: RecordMode) => void;
}) {
  const t = useT();
  return (
    <div className="field">
      <span id={id} className="field-label">{t("Recorded")}</span>
      <div className="seg w-full" role="group" aria-labelledby={id}>
        {RECORD_MODES.map((mode) => (
          <button
            key={mode}
            type="button"
            aria-pressed={value === mode}
            className="seg-opt flex-1"
            onClick={() => onChange(mode)}
          >
            {t(RECORD_MODE_LABEL[mode])}
          </button>
        ))}
      </div>
      <input
        type="hidden"
        name={RECURRING_FIELD.recordMode}
        value={value}
        readOnly
      />
      <p className="text-meta text-muted mt-1.5">{t(RECORD_MODE_NOTE[value])}</p>
    </div>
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

/** The amount, prefixed with the currency of the wallet it is paid from. */
function AmountField({
  id,
  currency,
  value,
  onChange,
  error,
}: {
  readonly id: string;
  readonly currency: CurrencyCode;
  readonly value: string;
  readonly onChange: (next: string) => void;
  readonly error?: string;
}) {
  const t = useT();
  return (
    <MoneyField
      id={id}
      name={RECURRING_FIELD.amount}
      label={t("Amount")}
      prefix={currency}
      value={value}
      onChange={onChange}
      mask={(text) => maskFigure(text, currency)}
      placeholder="150.000"
      error={error}
    />
  );
}
