"use client";

import { FormBanner } from "@/components/auth/form-feedback";
import { SubmitButton } from "@/components/auth/submit-button";
import { useAppChrome } from "@/components/shell/app-chrome";
import { SelectField, TextField } from "@/components/ui/form";
import { useFormSave } from "@/components/ui/use-form-save";
import { updateProfileAction } from "@/lib/auth/account-actions";
import {
  FIELD,
  FULL_NAME_MAX_LENGTH,
  FULL_NAME_MIN_LENGTH,
} from "@/lib/auth/fields";
import { CURRENCY_OPTIONS } from "@/lib/wallet-fields";
import type { CurrencyCode } from "@/types/ledger";
import { translateLabels } from "@/lib/i18n/translate";
import { useT } from "@/lib/i18n/client";

/** Settings → Profile: the name on the account, and what its totals are in. */
export function ProfileForm({
  fullName,
  baseCurrency,
}: {
  readonly fullName: string;
  readonly baseCurrency: CurrencyCode;
}) {
  const t = useT();
  const { showToast } = useAppChrome();
  const { state, isSaving, submit } = useFormSave(updateProfileAction, showToast);

  return (
    <form onSubmit={submit} className="mt-4 flex flex-col gap-3">
      {state.error ? <FormBanner tone="error" message={state.error} /> : null}

      <TextField
        id="profile-name"
        name={FIELD.fullName}
        label={t("Display name")}
        defaultValue={fullName}
        autoComplete="name"
        required
        minLength={FULL_NAME_MIN_LENGTH}
        maxLength={FULL_NAME_MAX_LENGTH}
        error={state.fieldErrors[FIELD.fullName]}
      />
      <div>
        <SelectField
          id="profile-currency"
          name={FIELD.currency}
          label={t("Primary currency")}
          options={translateLabels(t, CURRENCY_OPTIONS)}
          defaultValue={baseCurrency}
          error={state.fieldErrors[FIELD.currency]}
        />
        <p className="text-meta text-muted mt-1.5">{t("The headline totals are stated in this one. Nothing is converted: wallets in another currency keep their own line beside it.")}</p>
      </div>
      <SubmitButton
        pending={isSaving}
        pendingLabel={t("Saving…")}
        className="btn btn-primary self-start"
      >{t("Save profile")}</SubmitButton>
    </form>
  );
}
