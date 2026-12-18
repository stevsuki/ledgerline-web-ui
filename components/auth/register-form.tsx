"use client";

import { useActionState } from "react";

import { FormFeedback } from "@/components/auth/form-feedback";
import { SubmitButton } from "@/components/auth/submit-button";
import { SelectField, TextField, ToggleRow } from "@/components/ui/form";
import { registerAction } from "@/lib/auth/actions";
import {
  FIELD,
  FULL_NAME_MAX_LENGTH,
  FULL_NAME_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "@/lib/auth/fields";
import { IDLE_AUTH_STATE } from "@/lib/auth/form-state";
import { CURRENCY_OPTIONS } from "@/lib/wallet-fields";
import { useT } from "@/lib/i18n/client";
import { translateLabels } from "@/lib/i18n/translate";

/** The register card's fields. */
export function RegisterForm() {
  const t = useT();
  const [state, formAction, pending] = useActionState(
    registerAction,
    IDLE_AUTH_STATE,
  );

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <FormFeedback state={state} />

      <TextField
        id="register-name"
        name={FIELD.fullName}
        label={t("Full name")}
        placeholder={t("Rangga Aditama")}
        autoComplete="name"
        required
        minLength={FULL_NAME_MIN_LENGTH}
        maxLength={FULL_NAME_MAX_LENGTH}
        defaultValue={state.values[FIELD.fullName]}
        error={state.fieldErrors[FIELD.fullName]}
      />
      <TextField
        id="register-email"
        name={FIELD.email}
        label={t("Email")}
        type="email"
        placeholder="you@studio.id"
        autoComplete="email"
        required
        defaultValue={state.values[FIELD.email]}
        error={state.fieldErrors[FIELD.email]}
      />
      <TextField
        id="register-password"
        name={FIELD.password}
        label={t("Password")}
        type="password"
        placeholder={t("At least {PASSWORD_MIN_LENGTH} characters", { PASSWORD_MIN_LENGTH })}
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN_LENGTH}
        maxLength={PASSWORD_MAX_LENGTH}
        error={state.fieldErrors[FIELD.password]}
      />
      {/* Keyed on the answer: React puts a select back to the option it was
          mounted on once the action settles, which would undo the choice. */}
      <SelectField
        key={state.values[FIELD.currency]}
        id="register-currency"
        name={FIELD.currency}
        label={t("Primary currency")}
        options={translateLabels(t, CURRENCY_OPTIONS)}
        defaultValue={state.values[FIELD.currency]}
        error={state.fieldErrors[FIELD.currency]}
      />
      <ToggleRow
        id="register-terms"
        name={FIELD.terms}
        label={t("I agree to the terms and privacy policy")}
        labelFirst={false}
        required
      />

      <SubmitButton pending={pending} pendingLabel={t("Creating account…")}>{t("Create account")}</SubmitButton>
    </form>
  );
}
