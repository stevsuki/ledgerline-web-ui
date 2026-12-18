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

import { ThresholdField } from "@/components/budgets/threshold-field";
import { useAppChrome } from "@/components/shell/app-chrome";
import { MoneyField, SelectField, ToggleRow } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { SlideOver } from "@/components/ui/slide-over";
import { IDLE_AUTH_STATE, type AuthFormState } from "@/lib/auth/form-state";
import { BUDGET_FIELD } from "@/lib/budget-fields";
import { deleteBudgetAction, saveBudgetAction } from "@/lib/budgets/actions";
import type {
  BudgetCategoryChoice,
  BudgetDraft,
  BudgetRow,
} from "@/lib/data/budgets";
import { currencyPrefix, formatMoney, maskFigure } from "@/lib/format";
import type { CurrencyCode } from "@/types/ledger";
import { useT } from "@/lib/i18n/client";
import type { Translate } from "@/lib/i18n/translate";

/**
 * The budget editor: one field set behind both the "New budget" sheet and
 * every row's pencil. Both open as the same slide-over, as wallets and
 * categories do, so adding and correcting a budget look like one act.
 *
 * Add and edit share `<BudgetFields>` on purpose — the lesson the wallets sheet
 * already records. It matters twice over here, because until now a threshold
 * could only be *chosen at creation*: the budgets that already existed had no
 * edit affordance at all, so a 75% one could not be reached from the UI that
 * was supposed to set it.
 *
 * There is no icon picker. A budget wears the tile of the category it limits,
 * and that tile is chosen on `/categories` — offering it twice would let the
 * same category read two ways depending on which screen you were looking at.
 */

const NO_ERRORS: Readonly<Record<string, string>> = {};

/** Nothing to correct on a form that has not been rejected. */
type SaveState = {
  readonly formAction: (formData: FormData) => void;
  readonly isSaving: boolean;
  readonly fieldErrors: Readonly<Record<string, string>>;
  readonly error: string;
};

/**
 * One action serves every row, so its state outlives the form that failed. The
 * id echoed back in `values` is what stops a rejection on one budget greeting
 * the next one opened.
 */
function useBudgetSave(draftId: string, onSaved?: () => void): SaveState {
  const { showToast } = useAppChrome();

  const [state, formAction, isSaving] = useActionState(
    async (previousState: AuthFormState, formData: FormData) => {
      const next = await saveBudgetAction(previousState, formData);
      if (next.notice) {
        showToast(next.notice);
        onSaved?.();
      }
      return next;
    },
    IDLE_AUTH_STATE,
  );

  const isCurrent = (state.values[BUDGET_FIELD.id] ?? "") === draftId;

  return {
    formAction,
    isSaving,
    fieldErrors: isCurrent ? state.fieldErrors : NO_ERRORS,
    error: isCurrent ? state.error : "",
  };
}

/* ── the sheet ─────────────────────────────────────────────────────────── */

type EditorApi = {
  readonly open: (budget: BudgetRow) => void;
  /** Opens the blank sheet; null when no category is left to budget against. */
  readonly create: (() => void) | null;
};

/** Which sheet is up: a row being edited, or the blank one. */
type Sheet =
  | { readonly kind: "edit"; readonly budget: BudgetRow }
  | { readonly kind: "new" };

const EditorContext = createContext<EditorApi | null>(null);

function useEditor(): EditorApi {
  const context = useContext(EditorContext);
  if (!context) {
    throw new Error("Budget edit buttons must be inside <BudgetEditorProvider>");
  }
  return context;
}

export function BudgetEditorProvider({
  newDraft,
  categories,
  children,
}: {
  /** The blank budget, on the first free category; null when none is free. */
  readonly newDraft: BudgetDraft | null;
  /** The categories still free, for the blank sheet's select. */
  readonly categories: readonly BudgetCategoryChoice[];
  readonly children: ReactNode;
}) {
  const [sheet, setSheet] = useState<Sheet | null>(null);

  const open = useCallback(
    (budget: BudgetRow) => setSheet({ kind: "edit", budget }),
    [],
  );
  const close = useCallback(() => setSheet(null), []);
  const canCreate = newDraft !== null;
  const api = useMemo(
    () => ({
      open,
      create: canCreate ? () => setSheet({ kind: "new" }) : null,
    }),
    [open, canCreate],
  );

  return (
    <EditorContext.Provider value={api}>
      {children}
      {/* Mounted only while open, so the form starts clean every time. */}
      {sheet?.kind === "edit" ? (
        <EditSheet budget={sheet.budget} onClose={close} />
      ) : null}
      {sheet?.kind === "new" && newDraft ? (
        <NewSheet draft={newDraft} categories={categories} onClose={close} />
      ) : null}
    </EditorContext.Provider>
  );
}

/**
 * "Food & Drink · Rp30.000 of Rp3.500.000 · Rp1.500.000 rolled over".
 *
 * The figure the spend is stated against is the limit plus the carry, which is
 * what the row above states too — so the sheet names the carry rather than
 * leaving the Monthly limit field below it looking like it disagrees.
 */
function editSubtitle(t: Translate, budget: BudgetRow): string {
  const line = t("{label} · {spent} of {limit}", { label: budget.label, spent: budget.spent, limit: budget.limit });
  const { carriedOver, currency } = budget.draft;
  return carriedOver > 0
    ? t("{line} · {carriedOver} rolled over", { line, carriedOver: formatMoney(carriedOver, currency) })
    : line;
}

function EditSheet({
  budget,
  onClose,
}: {
  readonly budget: BudgetRow;
  readonly onClose: () => void;
}) {
  const t = useT();
  const { showToast } = useAppChrome();
  const formId = useId();
  const { draft } = budget;
  const save = useBudgetSave(draft.id, onClose);
  const [removeError, setRemoveError] = useState("");
  const [isRemoving, startRemoving] = useTransition();

  const isBusy = save.isSaving || isRemoving;

  /** The sheet stays open until the delete answers, or it unmounts mid-flight. */
  function remove(): void {
    if (!window.confirm(t("Remove the {label} budget?", { label: draft.label }))) {
      return;
    }

    startRemoving(async () => {
      const error = await deleteBudgetAction(draft.id);
      if (error) {
        setRemoveError(error);
        return;
      }
      showToast(t("{label} budget removed", { label: draft.label }));
      onClose();
    });
  }

  return (
    <SlideOver
      open
      onClose={onClose}
      title={t("Edit budget")}
      subtitle={editSubtitle(t, budget)}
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
            {isRemoving ? t("Removing…") : t("Remove budget")}
          </button>
        </>
      }
    >
      <BudgetFields
        formId={formId}
        formAction={save.formAction}
        fieldErrors={save.fieldErrors}
        bannerError={removeError || save.error}
        draft={draft}
        categories={[]}
      />
    </SlideOver>
  );
}

export function BudgetEditButton({ budget }: { readonly budget: BudgetRow }) {
  const t = useT();
  const { open } = useEditor();

  return (
    <button
      type="button"
      className="btn btn-icon btn-row"
      aria-label={t("Edit {label} budget", { label: budget.label })}
      onClick={() => open(budget)}
    >
      <Icon name="pencil" size={14} />
    </button>
  );
}

/* ── adding one ────────────────────────────────────────────────────────── */

/** The list a budget's category comes from — its own screen, one click away. */
const CATEGORIES_PATH = "/categories";

function NewSheet({
  draft,
  categories,
  onClose,
}: {
  readonly draft: BudgetDraft;
  readonly categories: readonly BudgetCategoryChoice[];
  readonly onClose: () => void;
}) {
  const t = useT();
  const formId = useId();
  const save = useBudgetSave(draft.id, onClose);

  return (
    <SlideOver
      open
      onClose={onClose}
      title={t("New budget")}
      subtitle={t("Measured against this cycle, and every one after it.")}
      footer={
        <>
          <button
            type="submit"
            form={formId}
            disabled={save.isSaving}
            className="btn btn-primary flex-1"
          >
            {save.isSaving ? t("Saving…") : t("Create budget")}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onClose}>{t("Cancel")}</button>
        </>
      }
    >
      {/* A budget is a limit on a category, so the list it draws from stays
          one click away — the sheet only offers the ones still free. */}
      <p className="text-meta text-muted">{t("Only categories without a budget are listed.")}{" "}
        <Link href={CATEGORIES_PATH} className="text-accent hover:underline">{t("Manage categories")}</Link>
      </p>
      <BudgetFields
        formId={formId}
        formAction={save.formAction}
        fieldErrors={save.fieldErrors}
        bannerError={save.error}
        draft={draft}
        categories={categories}
      />
    </SlideOver>
  );
}

/**
 * The last tile of the budget grid. With every category already budgeted
 * there is nothing for the sheet to offer, so the tile says so and leads to
 * the screen where another category is made.
 */
export function AddBudgetCard({ emptyNote }: { readonly emptyNote: string }) {
  const t = useT();
  const { create } = useEditor();

  if (create === null) {
    return (
      <Link href={CATEGORIES_PATH} className="add-tile">
        <Icon name="plus" size={22} />
        <span>
          {emptyNote}{" "}
          <span className="text-text underline">{t("Add a category")}</span>{" "}{t("to budget against.")}</span>
      </Link>
    );
  }

  return (
    <button type="button" className="add-tile" onClick={create}>
      <Icon name="plus" size={22} />{t("New budget")}</button>
  );
}

/* ── the fields ────────────────────────────────────────────────────────── */

function BudgetFields({
  formId,
  formAction,
  fieldErrors,
  bannerError,
  draft,
  categories,
}: {
  readonly formId: string;
  readonly formAction: (formData: FormData) => void;
  readonly fieldErrors: Readonly<Record<string, string>>;
  readonly bannerError: string;
  readonly draft: BudgetDraft;
  /** The categories still free. Empty when editing — a budget cannot move. */
  readonly categories: readonly BudgetCategoryChoice[];
}) {
  const t = useT();
  const isEdit = draft.id !== "";

  const [categoryId, setCategoryId] = useState(draft.categoryId);
  const [limit, setLimit] = useState(draft.limit);
  const [isFixed, setFixed] = useState(draft.isFixed);

  /** The label the fixed note names, following the select on a new budget. */
  const label =
    categories.find((choice) => choice.value === categoryId)?.label ??
    draft.label;

  return (
    <form id={formId} action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name={BUDGET_FIELD.id} value={draft.id} readOnly />
      <input
        type="hidden"
        name={BUDGET_FIELD.currency}
        value={draft.currency}
        readOnly
      />

      {bannerError ? (
        <p className="text-expense text-note" role="alert">
          {bannerError}
        </p>
      ) : null}

      <CategoryField
        formId={formId}
        draft={draft}
        categories={categories}
        isEdit={isEdit}
        value={categoryId}
        onChange={setCategoryId}
        error={fieldErrors[BUDGET_FIELD.category]}
      />

      <LimitField
        formId={formId}
        currency={draft.currency}
        value={limit}
        onChange={setLimit}
        error={fieldErrors[BUDGET_FIELD.limit]}
      />

      <ToggleRow
        id={`${formId}-fixed`}
        name={BUDGET_FIELD.isFixed}
        label={t("One fixed payment each month")}
        defaultChecked={draft.isFixed}
        onChange={setFixed}
      />

      {/* A fixed payment lands on its whole limit at once, so there is no
          approach to warn about and nothing to set. */}
      {isFixed ? (
        <p className="text-meta text-muted">
          {t("{label} is reported only if it goes over — which on a fixed payment means the amount itself changed.", { label })}</p>
      ) : (
        <ThresholdField
          defaultThreshold={draft.threshold}
          defaultIsCustom={draft.isCustomThreshold}
          limitText={limit}
          currency={draft.currency}
          carriedOver={draft.carriedOver}
          error={
            fieldErrors[BUDGET_FIELD.thresholdCustom] ??
            fieldErrors[BUDGET_FIELD.threshold]
          }
        />
      )}

      <ToggleRow
        id={`${formId}-rollover`}
        name={BUDGET_FIELD.rollover}
        label={t("Roll unspent amount forward")}
        defaultChecked={draft.rollover}
      />
    </form>
  );
}

/** A budget is the pairing of a category with a limit, so it cannot move. */
function CategoryField({
  formId,
  draft,
  categories,
  isEdit,
  value,
  onChange,
  error,
}: {
  readonly formId: string;
  readonly draft: BudgetDraft;
  readonly categories: readonly BudgetCategoryChoice[];
  readonly isEdit: boolean;
  readonly value: string;
  readonly onChange: (next: string) => void;
  readonly error?: string;
}) {
  const t = useT();
  if (isEdit) {
    return (
      <>
        <input
          type="hidden"
          name={BUDGET_FIELD.category}
          value={draft.categoryId}
          readOnly
        />
        <p className="text-meta text-muted">{t("Measured against every {label} transaction this cycle. Its tile and colour come from the category itself.", { label: draft.label })}</p>
      </>
    );
  }

  return (
    <SelectField
      id={`${formId}-category`}
      name={BUDGET_FIELD.category}
      label={t("Category")}
      options={categories.map((choice) => ({
        value: choice.value,
        label: choice.label,
      }))}
      value={value}
      onChange={onChange}
      error={error}
    />
  );
}

/** The limit, prefixed with the currency the budget is kept in. */
function LimitField({
  formId,
  currency,
  value,
  onChange,
  error,
}: {
  readonly formId: string;
  readonly currency: CurrencyCode;
  readonly value: string;
  readonly onChange: (next: string) => void;
  readonly error?: string;
}) {
  const t = useT();
  return (
    <MoneyField
      id={`${formId}-limit`}
      name={BUDGET_FIELD.limit}
      label={t("Monthly limit")}
      prefix={currencyPrefix(currency)}
      value={value}
      onChange={onChange}
      mask={(text) => maskFigure(text, currency)}
      placeholder="1.500.000"
      error={error}
    />
  );
}
