"use client";

import { useRouter } from "next/navigation";
import { useActionState, useId, useState, useTransition, type ReactNode } from "react";

import { useAppChrome } from "@/components/shell/app-chrome";
import { DateField } from "@/components/ui/date-field";
import { Field, MoneyField, SelectField } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { SlideOver } from "@/components/ui/slide-over";
import { IDLE_AUTH_STATE, type AuthFormState } from "@/lib/auth/form-state";
import type { CategoryChoice, SharedCategoryDraft } from "@/lib/data/shared";
import { maskFigure } from "@/lib/format";
import {
  createSharedBudgetAction,
  addSharedEntryAction,
  acceptInviteAction,
  declineInviteAction,
  deleteSharedBudgetAction,
  deleteSharedCategoryAction,
  deleteSharedEntryAction,
  inviteMemberAction,
  leaveSharedBudgetAction,
  removeMemberAction,
  renameSharedBudgetAction,
  saveSharedCategoryAction,
} from "@/lib/shared/actions";
import {
  SHARED_EMAIL_MAX_LENGTH,
  SHARED_ENTRY_KIND_LABEL,
  SHARED_ENTRY_KINDS,
  SHARED_FIELD,
  SHARED_NAME_MAX_LENGTH,
  SHARED_NOTE_MAX_LENGTH,
  SHARED_PATH,
  monthKeyOf,
  sharedHref,
  type SharedEntryKind,
} from "@/lib/shared-fields";
import { CURRENCY_ORDER } from "@/lib/wallet-fields";
import { cx } from "@/lib/tone";
import type { CurrencyCode } from "@/types/ledger";
import { useT } from "@/lib/i18n/client";

/**
 * The shared budget's forms. Each is a thin `<form action>` over one Server
 * Action in `lib/shared/actions.ts`; the client half adds the pending label,
 * the inline errors, the toast, and — for the few that change which budget is
 * on screen — the navigation that follows.
 */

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

/** Toasts a success and hands its echoed values to `onSaved`. */
function useSharedAction(
  action: FormAction,
  onSaved?: (values: Readonly<Record<string, string>>) => void,
): SaveState {
  const { showToast } = useAppChrome();

  const [state, formAction, isSaving] = useActionState(
    async (previousState: AuthFormState, formData: FormData) => {
      const next = await action(previousState, formData);
      if (next.notice) {
        showToast(next.notice);
        onSaved?.(next.values);
      }
      return next;
    },
    IDLE_AUTH_STATE,
  );

  return {
    formAction,
    isSaving,
    fieldErrors: state.fieldErrors,
    error: state.error,
  };
}

/** A click that confirms, calls an action answering "" on success, and toasts. */
function useConfirmedCall(): {
  readonly isWorking: boolean;
  readonly error: string;
  readonly run: (question: string, call: () => Promise<string>, done: () => void) => void;
} {
  const [isWorking, startWork] = useTransition();
  const [error, setError] = useState("");

  function run(question: string, call: () => Promise<string>, done: () => void): void {
    if (!window.confirm(question)) {
      return;
    }
    startWork(async () => {
      const failure = await call();
      setError(failure);
      if (!failure) {
        done();
      }
    });
  }

  return { isWorking, error, run };
}

/* ── a sheet behind a button ───────────────────────────────────────────── */

/**
 * Every form on this screen opens in a sheet from its own button, as on every
 * other list in the app — the screen used to carry six forms inline, and the
 * figures it exists to show were scattered between them.
 */
function useSheet(): {
  readonly isOpen: boolean;
  readonly open: () => void;
  readonly close: () => void;
} {
  const [isOpen, setIsOpen] = useState(false);
  return {
    isOpen,
    open: () => setIsOpen(true),
    close: () => setIsOpen(false),
  };
}

/** The pair every sheet's footer starts with. */
function SheetFooter({
  formId,
  isBusy,
  label,
  busyLabel,
  onClose,
  children,
}: {
  readonly formId: string;
  readonly isBusy: boolean;
  readonly label: string;
  readonly busyLabel: string;
  readonly onClose: () => void;
  /** A destructive action, set off to the right. */
  readonly children?: ReactNode;
}) {
  const t = useT();
  return (
    <>
      <button type="submit" form={formId} disabled={isBusy} className="btn btn-primary flex-1">
        {isBusy ? busyLabel : label}
      </button>
      <button type="button" className="btn btn-secondary" onClick={onClose}>{t("Cancel")}</button>
      {children}
    </>
  );
}

/* ── starting a budget ─────────────────────────────────────────────────── */

const CURRENCY_CHOICES = CURRENCY_ORDER.map((code) => ({ value: code, label: code }));

/** Name and currency; the owner is whoever creates it. */
function NewBudgetFields({ formId, save }: { readonly formId: string; readonly save: SaveState }) {
  const t = useT();
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState<string>(CURRENCY_ORDER[0]);

  return (
    <form id={formId} action={save.formAction} className="flex flex-col gap-3">
      <Banner message={save.error} />
      <InputField
        id={`${formId}-name`}
        name={SHARED_FIELD.name}
        label={t("Name")}
        value={name}
        onChange={setName}
        maxLength={SHARED_NAME_MAX_LENGTH}
        placeholder={t("Household")}
        required
        error={save.fieldErrors[SHARED_FIELD.name]}
      />
      <SelectField
        id={`${formId}-currency`}
        name={SHARED_FIELD.currency}
        label={t("Currency")}
        options={CURRENCY_CHOICES}
        value={currency}
        onChange={setCurrency}
        error={save.fieldErrors[SHARED_FIELD.currency]}
      />
    </form>
  );
}

/** Opens the budget just made, so its owner lands where they will set it up. */
function useCreateBudget(onDone?: () => void): SaveState {
  const router = useRouter();
  return useSharedAction(createSharedBudgetAction, (values) => {
    onDone?.();
    const id = values[SHARED_FIELD.budgetId];
    if (id) {
      router.push(sharedHref(id));
    }
  });
}

/** The first budget, on a screen with nothing else on it yet. */
export function NewSharedBudgetForm() {
  const t = useT();
  const formId = useId();
  const save = useCreateBudget();

  return (
    <>
      <NewBudgetFields formId={formId} save={save} />
      <button
        type="submit"
        form={formId}
        disabled={save.isSaving}
        className="btn btn-primary btn-block mt-4"
      >
        {save.isSaving ? t("Creating…") : t("Create shared budget")}
      </button>
    </>
  );
}

/** Another budget, kept with somebody else. */
export function NewSharedBudgetButton() {
  const t = useT();
  const sheet = useSheet();

  return (
    <>
      <button type="button" className="btn btn-secondary text-note gap-1.5" onClick={sheet.open}>
        <Icon name="plus" size={14} />{t("New budget")}</button>
      {sheet.isOpen ? <NewBudgetSheet onClose={sheet.close} /> : null}
    </>
  );
}

function NewBudgetSheet({ onClose }: { readonly onClose: () => void }) {
  const t = useT();
  const formId = useId();
  const save = useCreateBudget(onClose);

  return (
    <SlideOver
      open
      onClose={onClose}
      title={t("New shared budget")}
      subtitle={t("You become its owner, and invite whoever you keep it with.")}
      footer={
        <SheetFooter
          formId={formId}
          isBusy={save.isSaving}
          label={t("Create shared budget")}
          busyLabel={t("Creating…")}
          onClose={onClose}
        />
      }
    >
      <NewBudgetFields formId={formId} save={save} />
    </SlideOver>
  );
}

/* ── invitations addressed to you ──────────────────────────────────────── */

export function InviteResponse({
  inviteId,
  budgetName,
}: {
  readonly inviteId: string;
  readonly budgetName: string;
}) {
  const t = useT();
  const router = useRouter();
  const { showToast } = useAppChrome();
  const [isWorking, startWork] = useTransition();
  const [error, setError] = useState("");

  function accept(): void {
    startWork(async () => {
      const answer = await acceptInviteAction(inviteId);
      setError(answer.error);
      if (!answer.error) {
        showToast(t("You joined {budgetName}", { budgetName }));
        router.push(sharedHref(answer.budgetId));
      }
    });
  }

  function decline(): void {
    if (!window.confirm(t("Decline the invitation to {budgetName}?", { budgetName }))) {
      return;
    }
    startWork(async () => {
      const failure = await declineInviteAction(inviteId);
      setError(failure);
      if (!failure) {
        showToast(t("Invitation to {budgetName} declined", { budgetName }));
      }
    });
  }

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex gap-2">
        <button type="button" disabled={isWorking} className="btn btn-primary text-note" onClick={accept}>{t("Accept")}</button>
        <button type="button" disabled={isWorking} className="btn btn-secondary text-note" onClick={decline}>{t("Decline")}</button>
      </div>
      <Banner message={error} />
    </div>
  );
}

/* ── members ───────────────────────────────────────────────────────────── */

export function InviteMemberButton({
  budgetId,
  budgetName,
}: {
  readonly budgetId: string;
  readonly budgetName: string;
}) {
  const t = useT();
  const sheet = useSheet();

  return (
    <>
      <button type="button" className="btn btn-secondary text-note gap-1.5" onClick={sheet.open}>
        <Icon name="mail" size={14} />{t("Invite")}</button>
      {sheet.isOpen ? (
        <InviteSheet budgetId={budgetId} budgetName={budgetName} onClose={sheet.close} />
      ) : null}
    </>
  );
}

function InviteSheet({
  budgetId,
  budgetName,
  onClose,
}: {
  readonly budgetId: string;
  readonly budgetName: string;
  readonly onClose: () => void;
}) {
  const t = useT();
  const formId = useId();
  const [email, setEmail] = useState("");
  const save = useSharedAction(inviteMemberAction, onClose);

  return (
    <SlideOver
      open
      onClose={onClose}
      title={t("Invite a member")}
      subtitle={t("To keep {budgetName} with you", { budgetName })}
      footer={
        <SheetFooter
          formId={formId}
          isBusy={save.isSaving}
          label={t("Send invitation")}
          busyLabel={t("Sending…")}
          onClose={onClose}
        />
      }
    >
      <form id={formId} action={save.formAction} className="flex flex-col gap-3">
        <input type="hidden" name={SHARED_FIELD.budgetId} value={budgetId} readOnly />
        <Banner message={save.error} />
        <InputField
          id={`${formId}-email`}
          name={SHARED_FIELD.email}
          label={t("Email")}
          type="email"
          value={email}
          onChange={setEmail}
          maxLength={SHARED_EMAIL_MAX_LENGTH}
          placeholder="sari@example.com"
          required
          error={save.fieldErrors[SHARED_FIELD.email]}
        />
        <SheetNote>{t("No email is sent: they see the invitation on their Shared screen the next time they sign in, or once they register with this address.")}</SheetNote>
      </form>
    </SlideOver>
  );
}

export function RemoveMemberButton({
  budgetId,
  memberId,
  name,
  isInvited,
}: {
  readonly budgetId: string;
  readonly memberId: string;
  readonly name: string;
  readonly isInvited: boolean;
}) {
  const t = useT();
  const { showToast } = useAppChrome();
  const call = useConfirmedCall();
  const verb = isInvited ? t("Withdraw the invitation to") : t("Remove");
  const label = `${verb} ${name}`;

  return (
    <span className="flex flex-col items-end">
      <button
        type="button"
        disabled={call.isWorking}
        className="btn btn-icon btn-row btn-remove"
        aria-label={label}
        title={label}
        onClick={() =>
          call.run(
            isInvited
              ? `${label}?`
              : t("{label} from this budget? What they recorded stays.", { label }),
            () => removeMemberAction(budgetId, memberId),
            () => showToast(isInvited ? t("Invitation to {name} withdrawn", { name }) : t("{name} removed", { name })),
          )
        }
      >
        <Icon name="x" size={14} />
      </button>
      <Banner message={call.error} />
    </span>
  );
}

/* ── the budget itself ─────────────────────────────────────────────────── */

export function BudgetSettingsButton({
  budgetId,
  name,
  isOwner,
}: {
  readonly budgetId: string;
  readonly name: string;
  readonly isOwner: boolean;
}) {
  const t = useT();
  const sheet = useSheet();

  return (
    <>
      <button
        type="button"
        className="btn btn-secondary btn-icon"
        aria-label={t("{name} settings", { name })}
        title={t("Settings")}
        onClick={sheet.open}
      >
        <Icon name="gear" size={16} />
      </button>
      {sheet.isOpen && isOwner ? (
        <OwnerSettingsSheet budgetId={budgetId} name={name} onClose={sheet.close} />
      ) : null}
      {sheet.isOpen && !isOwner ? (
        <MemberSettingsSheet budgetId={budgetId} name={name} onClose={sheet.close} />
      ) : null}
    </>
  );
}

/** Deleting or leaving takes the budget off this screen, so it goes back to the first. */
function useLeaveScreen(): (message: string) => void {
  const router = useRouter();
  const { showToast } = useAppChrome();
  return (message: string) => {
    showToast(message);
    router.replace(SHARED_PATH);
  };
}

function OwnerSettingsSheet({
  budgetId,
  name,
  onClose,
}: {
  readonly budgetId: string;
  readonly name: string;
  readonly onClose: () => void;
}) {
  const t = useT();
  const formId = useId();
  const [value, setValue] = useState(name);
  const save = useSharedAction(renameSharedBudgetAction, onClose);
  const call = useConfirmedCall();
  const leave = useLeaveScreen();
  const isBusy = save.isSaving || call.isWorking;

  return (
    <SlideOver
      open
      onClose={onClose}
      title={t("Budget settings")}
      subtitle={t("{name} · only you, as owner, see these", { name })}
      footer={
        <SheetFooter
          formId={formId}
          isBusy={isBusy}
          label={t("Save changes")}
          busyLabel={t("Saving…")}
          onClose={onClose}
        >
          <button
            type="button"
            disabled={isBusy}
            className="btn btn-ghost text-expense ml-auto"
            onClick={() =>
              call.run(
                t("Delete {name} for every member? Its categories and entries go with it.", { name }),
                () => deleteSharedBudgetAction(budgetId),
                () => leave(t("{name} deleted", { name })),
              )
            }
          >
            {call.isWorking ? t("Deleting…") : t("Delete budget")}
          </button>
        </SheetFooter>
      }
    >
      <Banner message={call.error} />
      <form id={formId} action={save.formAction} className="flex flex-col gap-3">
        <input type="hidden" name={SHARED_FIELD.budgetId} value={budgetId} readOnly />
        <Banner message={save.error} />
        <InputField
          id={`${formId}-name`}
          name={SHARED_FIELD.name}
          label={t("Name")}
          value={value}
          onChange={setValue}
          maxLength={SHARED_NAME_MAX_LENGTH}
          required
          error={save.fieldErrors[SHARED_FIELD.name]}
        />
        <SheetNote>{t("Deleting removes the budget for every member, with its categories and entries. Nobody's own transactions or wallets are touched.")}</SheetNote>
      </form>
    </SlideOver>
  );
}

function MemberSettingsSheet({
  budgetId,
  name,
  onClose,
}: {
  readonly budgetId: string;
  readonly name: string;
  readonly onClose: () => void;
}) {
  const t = useT();
  const call = useConfirmedCall();
  const leave = useLeaveScreen();

  return (
    <SlideOver
      open
      onClose={onClose}
      title={t("Budget settings")}
      subtitle={t("You are a member of {name}", { name })}
      footer={
        <>
          <button
            type="button"
            disabled={call.isWorking}
            className="btn btn-secondary text-expense flex-1"
            onClick={() =>
              call.run(
                t("Leave {name}? You will need a new invitation to come back.", { name }),
                () => leaveSharedBudgetAction(budgetId),
                () => leave(t("You left {name}", { name })),
              )
            }
          >
            {call.isWorking ? t("Leaving…") : t("Leave budget")}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onClose}>{t("Cancel")}</button>
        </>
      }
    >
      <Banner message={call.error} />
      <SheetNote>{t("Leaving takes you off this budget. What you recorded stays on it, and only its owner can rename or delete it.")}</SheetNote>
    </SlideOver>
  );
}

/* ── categories ────────────────────────────────────────────────────────── */

const BLANK_CATEGORY: SharedCategoryDraft = { id: "", name: "", monthlyLimit: "" };

function CategoryFields({
  formId,
  budgetId,
  currency,
  draft,
  save,
}: {
  readonly formId: string;
  readonly budgetId: string;
  readonly currency: CurrencyCode;
  readonly draft: SharedCategoryDraft;
  readonly save: SaveState;
}) {
  const t = useT();
  const [name, setName] = useState(draft.name);
  const [limit, setLimit] = useState(draft.monthlyLimit);

  return (
    <form id={formId} action={save.formAction} className="flex flex-col gap-3">
      <input type="hidden" name={SHARED_FIELD.budgetId} value={budgetId} readOnly />
      <input type="hidden" name={SHARED_FIELD.id} value={draft.id} readOnly />
      <input type="hidden" name={SHARED_FIELD.currency} value={currency} readOnly />
      <Banner message={save.error} />
      <InputField
        id={`${formId}-name`}
        name={SHARED_FIELD.name}
        label={t("Category")}
        value={name}
        onChange={setName}
        maxLength={SHARED_NAME_MAX_LENGTH}
        placeholder={t("Groceries")}
        required
        error={save.fieldErrors[SHARED_FIELD.name]}
      />
      <AmountField
        id={`${formId}-limit`}
        name={SHARED_FIELD.monthlyLimit}
        label={t("Monthly limit")}
        currency={currency}
        value={limit}
        onChange={setLimit}
        error={save.fieldErrors[SHARED_FIELD.monthlyLimit]}
      />
      <SheetNote>{t("Its limit is added to the shared limit.")}</SheetNote>
    </form>
  );
}

export function AddCategoryButton({
  budgetId,
  currency,
}: {
  readonly budgetId: string;
  readonly currency: CurrencyCode;
}) {
  const t = useT();
  const sheet = useSheet();

  return (
    <>
      <button type="button" className="btn btn-secondary text-note gap-1.5" onClick={sheet.open}>
        <Icon name="plus" size={14} />{t("Add")}</button>
      {sheet.isOpen ? (
        <CategorySheet
          budgetId={budgetId}
          currency={currency}
          draft={BLANK_CATEGORY}
          onClose={sheet.close}
        />
      ) : null}
    </>
  );
}

export function EditCategoryButton({
  budgetId,
  currency,
  draft,
}: {
  readonly budgetId: string;
  readonly currency: CurrencyCode;
  readonly draft: SharedCategoryDraft;
}) {
  const t = useT();
  const sheet = useSheet();

  return (
    <>
      <button
        type="button"
        className="btn btn-icon btn-row flex-none"
        aria-label={t("Edit {name}", { name: draft.name })}
        title={t("Edit {name}", { name: draft.name })}
        onClick={sheet.open}
      >
        <Icon name="pencil" size={14} />
      </button>
      {sheet.isOpen ? (
        <CategorySheet
          budgetId={budgetId}
          currency={currency}
          draft={draft}
          onClose={sheet.close}
        />
      ) : null}
    </>
  );
}

/** One sheet adds and edits, as everywhere else; only an existing one can be removed. */
function CategorySheet({
  budgetId,
  currency,
  draft,
  onClose,
}: {
  readonly budgetId: string;
  readonly currency: CurrencyCode;
  readonly draft: SharedCategoryDraft;
  readonly onClose: () => void;
}) {
  const t = useT();
  const formId = useId();
  const { showToast } = useAppChrome();
  const save = useSharedAction(saveSharedCategoryAction, onClose);
  const call = useConfirmedCall();
  const isBusy = save.isSaving || call.isWorking;
  const isNew = draft.id === "";

  return (
    <SlideOver
      open
      onClose={onClose}
      title={isNew ? t("New category") : t("Edit category")}
      subtitle={
        isNew
          ? t("A share of the budget with a monthly limit of its own")
          : t("{name} · {currency} {monthlyLimit} a month", { name: draft.name, currency, monthlyLimit: draft.monthlyLimit })
      }
      footer={
        <SheetFooter
          formId={formId}
          isBusy={isBusy}
          label={isNew ? t("Add category") : t("Save changes")}
          busyLabel={t("Saving…")}
          onClose={onClose}
        >
          {isNew ? null : (
            <button
              type="button"
              disabled={isBusy}
              className="btn btn-ghost text-expense ml-auto"
              onClick={() =>
                call.run(
                  t("Remove {name}? Its limit comes off the shared limit.", { name: draft.name }),
                  () => deleteSharedCategoryAction(budgetId, draft.id),
                  () => {
                    showToast(t("{name} removed", { name: draft.name }));
                    onClose();
                  },
                )
              }
            >
              {call.isWorking ? t("Removing…") : t("Remove")}
            </button>
          )}
        </SheetFooter>
      }
    >
      <Banner message={call.error} />
      <CategoryFields formId={formId} budgetId={budgetId} currency={currency} draft={draft} save={save} />
    </SlideOver>
  );
}

/* ── entries ───────────────────────────────────────────────────────────── */

type EntryContext = {
  readonly budgetId: string;
  readonly budgetName: string;
  readonly currency: CurrencyCode;
  readonly today: string;
  readonly categories: readonly CategoryChoice[];
};

export function RecordEntryButton(props: EntryContext) {
  const t = useT();
  const sheet = useSheet();

  return (
    <>
      <button type="button" className="btn btn-primary text-note gap-1.5" onClick={sheet.open}>
        <Icon name="plus" size={14} />{t("Record")}</button>
      {sheet.isOpen ? <RecordSheet {...props} onClose={sheet.close} /> : null}
    </>
  );
}

function RecordSheet({
  budgetId,
  budgetName,
  currency,
  today,
  categories,
  onClose,
}: EntryContext & { readonly onClose: () => void }) {
  const t = useT();
  const formId = useId();
  const [kind, setKind] = useState<SharedEntryKind>(categories.length > 0 ? "expense" : "contribution");
  const [categoryId, setCategoryId] = useState(categories[0]?.value ?? "");
  const [amount, setAmount] = useState("");
  const [on, setOn] = useState(today);
  const [note, setNote] = useState("");
  const router = useRouter();
  const save = useSharedAction(addSharedEntryAction, (values) => {
    onClose();
    // An entry dated back is not on this month's list; open the one it landed in.
    const month = monthKeyOf(values[SHARED_FIELD.occurredOn] ?? "");
    if (month && month !== monthKeyOf(today)) {
      router.push(sharedHref(budgetId, month));
    }
  });

  const isExpense = kind === "expense";
  const isBlocked = isExpense && categories.length === 0;

  return (
    <SlideOver
      open
      onClose={onClose}
      title={t("Record an entry")}
      subtitle={t("Into or out of {budgetName}", { budgetName })}
      footer={
        <>
          <button
            type="submit"
            form={formId}
            disabled={save.isSaving || isBlocked}
            className="btn btn-primary flex-1"
          >
            {save.isSaving ? t("Saving…") : t("Record")}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onClose}>{t("Cancel")}</button>
        </>
      }
    >
      <form id={formId} action={save.formAction} className="flex flex-col gap-3">
        <input type="hidden" name={SHARED_FIELD.budgetId} value={budgetId} readOnly />
        <input type="hidden" name={SHARED_FIELD.currency} value={currency} readOnly />
        <Banner message={save.error} />

        <KindSegment name={SHARED_FIELD.kind} value={kind} onChange={setKind} />

        {isExpense && categories.length > 0 ? (
          <SelectField
            id={`${formId}-category`}
            name={SHARED_FIELD.categoryId}
            label={t("Category")}
            options={categories}
            value={categoryId}
            onChange={setCategoryId}
            error={save.fieldErrors[SHARED_FIELD.categoryId]}
          />
        ) : null}
        {isBlocked ? (
          <SheetNote>{t("Spending is filed under a category, and this budget has none yet. The owner adds them under Categories.")}</SheetNote>
        ) : null}

        <AmountField
          id={`${formId}-amount`}
          name={SHARED_FIELD.amount}
          label={t("Amount")}
          currency={currency}
          value={amount}
          onChange={setAmount}
          error={save.fieldErrors[SHARED_FIELD.amount]}
        />
        <DateField
          id={`${formId}-on`}
          name={SHARED_FIELD.occurredOn}
          label={t("Date")}
          value={on}
          onChange={setOn}
          max={today}
          required
          error={save.fieldErrors[SHARED_FIELD.occurredOn]}
        />
        <InputField
          id={`${formId}-note`}
          name={SHARED_FIELD.note}
          label={t("Note (optional)")}
          value={note}
          onChange={setNote}
          maxLength={SHARED_NOTE_MAX_LENGTH}
          placeholder={isExpense ? t("Weekly groceries") : t("August share")}
        />
        <SheetNote>{t("Recorded on this shared budget only. Nothing is added to your own transactions and no wallet balance changes.")}</SheetNote>
      </form>
    </SlideOver>
  );
}

export function RemoveEntryButton({
  budgetId,
  entryId,
  label,
}: {
  readonly budgetId: string;
  readonly entryId: string;
  readonly label: string;
}) {
  const t = useT();
  const { showToast } = useAppChrome();
  const call = useConfirmedCall();

  return (
    <span className="flex flex-col items-end">
      <button
        type="button"
        disabled={call.isWorking}
        className="btn btn-icon btn-row btn-remove"
        aria-label={t("Remove {label}", { label })}
        title={t("Remove {label}", { label })}
        onClick={() =>
          call.run(
            t("Remove {label}?", { label }),
            () => deleteSharedEntryAction(budgetId, entryId),
            () => showToast(t("{label} removed", { label })),
          )
        }
      >
        <Icon name="x" size={14} />
      </button>
      <Banner message={call.error} />
    </span>
  );
}

/* ── fields ────────────────────────────────────────────────────────────── */

/** The muted line a sheet closes on, saying what the form does and does not touch. */
function SheetNote({ children }: { readonly children: ReactNode }) {
  return <p className="text-meta text-muted">{children}</p>;
}

function KindSegment({
  name,
  value,
  onChange,
}: {
  readonly name: string;
  readonly value: SharedEntryKind;
  readonly onChange: (next: SharedEntryKind) => void;
}) {
  const t = useT();
  return (
    <div className="seg w-full" role="group" aria-label={t("What happened")}>
      {SHARED_ENTRY_KINDS.map((kind) => (
        <label key={kind} className="seg-opt flex-1 justify-center">
          <input
            type="radio"
            name={name}
            value={kind}
            checked={value === kind}
            onChange={() => onChange(kind)}
          />
          {t(SHARED_ENTRY_KIND_LABEL[kind])}
        </label>
      ))}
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
  type = "text",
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
  readonly type?: "text" | "email";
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
        type={type}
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

/** A figure, prefixed with the budget's currency. */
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
