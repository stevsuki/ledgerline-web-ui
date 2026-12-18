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
import {
  Field,
  MoneyField,
  SegmentedControl,
  SelectField,
} from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { IconChoiceField } from "@/components/ui/icon-picker";
import { SlideOver } from "@/components/ui/slide-over";
import { IDLE_AUTH_STATE, type AuthFormState } from "@/lib/auth/form-state";
import type { GoalCard, GoalDraft, WalletChoice } from "@/lib/data/goals";
import { maskFigure } from "@/lib/format";
import {
  GOAL_FIELD,
  GOAL_NAME_MAX_LENGTH,
  GOAL_NOTE_MAX_LENGTH,
  goalIconChoices,
} from "@/lib/goal-fields";
import {
  addContributionAction,
  deleteContributionAction,
  deleteGoalAction,
  loadContributionsAction,
  saveGoalAction,
  type ContributionHistory,
} from "@/lib/goals/actions";
import type { IconKey } from "@/lib/icon-choice";
import { cx } from "@/lib/tone";
import type { CurrencyCode } from "@/types/ledger";
import { translateLabels } from "@/lib/i18n/translate";
import { useT } from "@/lib/i18n/client";

/**
 * The goal editor: one field set behind the "New goal" panel and every card's
 * Edit button, plus the sheet that puts money aside or takes it back out.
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

/** The echoed id keeps a rejection on one goal from greeting the next one opened. */
function useGoalAction(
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

  const isCurrent = (state.values[GOAL_FIELD.id] ?? "") === draftId;

  return {
    formAction,
    isSaving,
    fieldErrors: isCurrent ? state.fieldErrors : NO_ERRORS,
    error: isCurrent ? state.error : "",
  };
}

/* ── the sheets ────────────────────────────────────────────────────────── */

type Sheet =
  | { readonly kind: "edit" | "fund"; readonly card: GoalCard }
  | { readonly kind: "new" };

type EditorApi = {
  readonly edit: (card: GoalCard) => void;
  readonly fund: (card: GoalCard) => void;
  /** Opens the blank sheet; null when there is no wallet to keep a goal in. */
  readonly create: (() => void) | null;
};

const EditorContext = createContext<EditorApi | null>(null);

function useEditor(): EditorApi {
  const context = useContext(EditorContext);
  if (!context) {
    throw new Error("Goal card buttons must be inside <GoalEditorProvider>");
  }
  return context;
}

export function GoalEditorProvider({
  wallets,
  today,
  newDraft,
  children,
}: {
  readonly wallets: readonly WalletChoice[];
  readonly today: string;
  /** The blank goal; null when there is no wallet to keep one in. */
  readonly newDraft: GoalDraft | null;
  readonly children: ReactNode;
}) {
  const [sheet, setSheet] = useState<Sheet | null>(null);

  const close = useCallback(() => setSheet(null), []);
  const canCreate = newDraft !== null;
  const api = useMemo(
    () => ({
      edit: (card: GoalCard) => setSheet({ kind: "edit", card }),
      fund: (card: GoalCard) => setSheet({ kind: "fund", card }),
      create: canCreate ? () => setSheet({ kind: "new" }) : null,
    }),
    [canCreate],
  );

  return (
    <EditorContext.Provider value={api}>
      {children}
      {sheet?.kind === "edit" ? (
        <EditSheet card={sheet.card} wallets={wallets} onClose={close} />
      ) : null}
      {sheet?.kind === "fund" ? (
        <FundSheet card={sheet.card} today={today} onClose={close} />
      ) : null}
      {sheet?.kind === "new" && newDraft ? (
        <NewSheet draft={newDraft} wallets={wallets} onClose={close} />
      ) : null}
    </EditorContext.Provider>
  );
}

function EditSheet({
  card,
  wallets,
  onClose,
}: {
  readonly card: GoalCard;
  readonly wallets: readonly WalletChoice[];
  readonly onClose: () => void;
}) {
  const t = useT();
  const { showToast } = useAppChrome();
  const formId = useId();
  const { draft } = card;
  const save = useGoalAction(saveGoalAction, draft.id, onClose);
  const [removeError, setRemoveError] = useState("");
  const [isRemoving, startRemoving] = useTransition();

  const isBusy = save.isSaving || isRemoving;

  function remove(): void {
    if (!window.confirm(t("Delete {name}? Its history goes with it.", { name: draft.name }))) {
      return;
    }

    startRemoving(async () => {
      const error = await deleteGoalAction(draft.id);
      if (error) {
        setRemoveError(error);
        return;
      }
      showToast(t("{name} deleted", { name: draft.name }));
      onClose();
    });
  }

  return (
    <SlideOver
      open
      onClose={onClose}
      title={t("Edit goal")}
      subtitle={t("{name} · {saved} of {target}", { name: card.name, saved: card.saved, target: card.target })}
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
            {isRemoving ? t("Deleting…") : t("Delete goal")}
          </button>
        </>
      }
    >
      <GoalFields
        formId={formId}
        save={save}
        bannerError={removeError || save.error}
        draft={draft}
        wallets={wallets}
      />
      <History goalId={draft.id} currency={draft.currency} />
    </SlideOver>
  );
}

const IDLE_HISTORY: ContributionHistory = { items: [], error: "" };

/** Read when the sheet opens; a line taken back here is gone from the total too. */
function History({
  goalId,
  currency,
}: {
  readonly goalId: string;
  readonly currency: CurrencyCode;
}) {
  const t = useT();
  const { showToast } = useAppChrome();
  const [history, setHistory] = useState<ContributionHistory | null>(null);
  const [isWorking, startWork] = useTransition();

  useEffect(() => {
    let isLive = true;
    loadContributionsAction(goalId, currency).then((loaded) => {
      if (isLive) {
        setHistory(loaded);
      }
    });
    return () => {
      isLive = false;
    };
  }, [goalId, currency]);

  function takeBack(id: string, amount: string): void {
    if (!window.confirm(t("Remove the {amount} entry from this goal?", { amount }))) {
      return;
    }
    startWork(async () => {
      const error = await deleteContributionAction(goalId, id);
      if (error) {
        setHistory((current) => ({ ...(current ?? IDLE_HISTORY), error }));
        return;
      }
      showToast(t("{amount} entry removed", { amount }));
      setHistory(await loadContributionsAction(goalId, currency));
    });
  }

  return (
    <section className="mt-6" aria-labelledby={`${goalId}-history`}>
      <h3
        id={`${goalId}-history`}
        className="text-muted text-[10.5px] font-semibold tracking-[0.12em] uppercase"
      >{t("History")}</h3>
      {history === null ? (
        <p className="text-meta text-muted mt-2">{t("Reading…")}</p>
      ) : null}
      <Banner message={history?.error ?? ""} />
      {history?.items.length === 0 && !history.error ? (
        <p className="text-meta text-muted mt-2">{t("Nothing put aside yet.")}</p>
      ) : null}
      <ul className="mt-2 flex flex-col gap-1.5">
        {history?.items.map((item) => (
          <li
            key={item.id}
            className="inset flex items-center gap-3 px-3 py-2"
          >
            <div className="min-w-0 flex-1">
              <p
                className={cx(
                  "text-note font-semibold tabular-nums",
                  item.isWithdrawal ? "text-expense" : "text-income",
                )}
              >
                {item.amount}
              </p>
              <p className="text-meta text-muted truncate">
                {item.date}
                {item.note ? ` · ${item.note}` : null}
              </p>
            </div>
            <button
              type="button"
              disabled={isWorking}
              className="btn btn-icon btn-row btn-remove"
              aria-label={t("Remove the {amount} entry from {date}", { amount: item.amount, date: item.date })}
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

const DIRECTION_OPTIONS = [
  { value: "in", label: "Add funds" },
  { value: "out", label: "Withdraw" },
] as const;

/** Money put aside is an earmark: no transaction is recorded and no wallet moves. */
function FundSheet({
  card,
  today,
  onClose,
}: {
  readonly card: GoalCard;
  readonly today: string;
  readonly onClose: () => void;
}) {
  const t = useT();
  const formId = useId();
  const { draft } = card;
  const save = useGoalAction(addContributionAction, draft.id, onClose);
  const [amount, setAmount] = useState("");
  const [on, setOn] = useState(today);
  const [note, setNote] = useState("");

  return (
    <SlideOver
      open
      onClose={onClose}
      title={t("Move money")}
      subtitle={t("{name} · {saved} of {target}", { name: card.name, saved: card.saved, target: card.target })}
      footer={
        <>
          <button
            type="submit"
            form={formId}
            disabled={save.isSaving}
            className="btn btn-primary flex-1"
          >
            {save.isSaving ? t("Saving…") : t("Save")}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onClose}>{t("Cancel")}</button>
        </>
      }
    >
      <form id={formId} action={save.formAction} className="flex flex-col gap-3">
        <input type="hidden" name={GOAL_FIELD.id} value={draft.id} readOnly />
        <input
          type="hidden"
          name={GOAL_FIELD.currency}
          value={draft.currency}
          readOnly
        />

        <Banner message={save.error} />

        <SegmentedControl
          name={GOAL_FIELD.direction}
          options={translateLabels(t, DIRECTION_OPTIONS)}
          defaultValue={card.isAchieved ? "out" : "in"}
          fill
        />

        <p className="text-meta text-muted">{t("Sets money aside in {wallet} for this goal. No transaction is recorded and the wallet balance does not change.", { wallet: card.wallet || t("its wallet") })}</p>

        <AmountField
          id={`${formId}-amount`}
          name={GOAL_FIELD.amount}
          label={t("Amount")}
          currency={draft.currency}
          value={amount}
          onChange={setAmount}
          error={save.fieldErrors[GOAL_FIELD.amount]}
        />

        <DateField
          id={`${formId}-on`}
          name={GOAL_FIELD.contributedOn}
          label={t("Date")}
          value={on}
          onChange={setOn}
          max={today}
          error={save.fieldErrors[GOAL_FIELD.contributedOn]}
        />

        <InputField
          id={`${formId}-note`}
          name={GOAL_FIELD.note}
          label={t("Note (optional)")}
          value={note}
          onChange={setNote}
          maxLength={GOAL_NOTE_MAX_LENGTH}
          placeholder={t("Payday transfer")}
        />
      </form>
    </SlideOver>
  );
}

export function GoalCardActions({ card }: { readonly card: GoalCard }) {
  const t = useT();
  const { edit, fund } = useEditor();

  return (
    <div className="mt-4.5 flex flex-wrap gap-2">
      <button
        type="button"
        className="btn btn-primary text-[13px]"
        onClick={() => fund(card)}
      >
        {card.isAchieved ? t("Withdraw") : t("Add funds")}
      </button>
      <button
        type="button"
        className="btn btn-secondary text-[13px]"
        onClick={() => edit(card)}
      >{t("Edit goal")}</button>
    </div>
  );
}

/* ── adding one ────────────────────────────────────────────────────────── */

const WALLETS_PATH = "/wallets";

function NewSheet({
  draft,
  wallets,
  onClose,
}: {
  readonly draft: GoalDraft;
  readonly wallets: readonly WalletChoice[];
  readonly onClose: () => void;
}) {
  const t = useT();
  const formId = useId();
  const save = useGoalAction(saveGoalAction, draft.id, onClose);

  return (
    <SlideOver
      open
      onClose={onClose}
      title={t("New goal")}
      subtitle={t("Money put aside is set apart in its wallet; nothing is spent.")}
      footer={
        <>
          <button
            type="submit"
            form={formId}
            disabled={save.isSaving}
            className="btn btn-primary flex-1"
          >
            {save.isSaving ? t("Saving…") : t("Create goal")}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onClose}>{t("Cancel")}</button>
        </>
      }
    >
      <GoalFields
        formId={formId}
        save={save}
        bannerError={save.error}
        draft={draft}
        wallets={wallets}
      />
    </SlideOver>
  );
}

/**
 * The last tile of the goal grid. A goal's money is kept in a wallet, so with
 * none there is nothing to create yet, and the tile leads to where one is made.
 */
export function AddGoalCard() {
  const t = useT();
  const { create } = useEditor();

  if (create === null) {
    return (
      <Link href={WALLETS_PATH} className="add-tile">
        <Icon name="plus" size={22} />
        <span>{t("Add a wallet first — a goal's money is kept in one.")}{" "}
          <span className="text-text underline">{t("Open wallets")}</span>
        </span>
      </Link>
    );
  }

  return (
    <button type="button" className="add-tile" onClick={create}>
      <Icon name="plus" size={22} />{t("New goal")}</button>
  );
}

/* ── the fields ────────────────────────────────────────────────────────── */

function GoalFields({
  formId,
  save,
  bannerError,
  draft,
  wallets,
}: {
  readonly formId: string;
  readonly save: SaveState;
  readonly bannerError: string;
  readonly draft: GoalDraft;
  readonly wallets: readonly WalletChoice[];
}) {
  const t = useT();
  const isEdit = draft.id !== "";
  const { fieldErrors } = save;

  // Controlled, so a rejected save keeps what was typed.
  const [name, setName] = useState(draft.name);
  const [icon, setIcon] = useState<IconKey>(draft.icon);
  const [walletId, setWalletId] = useState(draft.walletId);
  const [target, setTarget] = useState(draft.targetAmount);
  const [targetDate, setTargetDate] = useState(draft.targetDate);
  const [opening, setOpening] = useState(draft.openingAmount);

  const currency =
    wallets.find((wallet) => wallet.value === walletId)?.currency ??
    draft.currency;

  return (
    <form id={formId} action={save.formAction} className="flex flex-col gap-3">
      <input type="hidden" name={GOAL_FIELD.id} value={draft.id} readOnly />
      <input type="hidden" name={GOAL_FIELD.currency} value={currency} readOnly />

      <Banner message={bannerError} />

      <InputField
        id={`${formId}-name`}
        name={GOAL_FIELD.name}
        label={t("Goal name")}
        value={name}
        onChange={setName}
        maxLength={GOAL_NAME_MAX_LENGTH}
        placeholder={t("Motorcycle service fund")}
        required
        error={fieldErrors[GOAL_FIELD.name]}
      />

      <SelectField
        id={`${formId}-wallet`}
        name={GOAL_FIELD.wallet}
        label={t("Kept in")}
        options={wallets}
        value={walletId}
        onChange={setWalletId}
        error={fieldErrors[GOAL_FIELD.wallet]}
      />

      <AmountField
        id={`${formId}-target`}
        name={GOAL_FIELD.targetAmount}
        label={t("Target amount")}
        currency={currency}
        value={target}
        onChange={setTarget}
        error={fieldErrors[GOAL_FIELD.targetAmount]}
      />

      <DateField
        id={`${formId}-date`}
        name={GOAL_FIELD.targetDate}
        label={t("Target date (optional)")}
        value={targetDate}
        onChange={setTargetDate}
        error={fieldErrors[GOAL_FIELD.targetDate]}
      />

      {isEdit ? null : (
        <AmountField
          id={`${formId}-opening`}
          name={GOAL_FIELD.openingAmount}
          label={t("Already saved (optional)")}
          currency={currency}
          value={opening}
          onChange={setOpening}
          error={fieldErrors[GOAL_FIELD.openingAmount]}
        />
      )}

      <IconChoiceField
        id={`${formId}-icon`}
        name={GOAL_FIELD.icon}
        label={t("Icon")}
        choices={goalIconChoices(icon)}
        value={icon}
        onChange={setIcon}
      />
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

/** A figure, prefixed with the currency of the wallet the goal is kept in. */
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
