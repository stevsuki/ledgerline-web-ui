"use client";

import { useActionState } from "react";

import { FormFeedback } from "@/components/auth/form-feedback";
import { SubmitButton } from "@/components/auth/submit-button";
import { TextField } from "@/components/ui/form";
import { maskDigits } from "@/lib/format";
import { resetRequestAction } from "@/lib/auth/actions";
import { FIELD, OTP_LENGTH } from "@/lib/auth/fields";
import { IDLE_AUTH_STATE } from "@/lib/auth/form-state";
import { useT } from "@/lib/i18n/client";

/** Leg one of the reset: claim the email, then prove the code sent to it. */
export function ResetRequestForm() {
  const t = useT();
  const [state, formAction, pending] = useActionState(
    resetRequestAction,
    IDLE_AUTH_STATE,
  );

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <FormFeedback state={state} />

      {/* The send button sits on the field's baseline. */}
      <div className="flex items-start gap-2">
        <TextField
          id="reset-email"
          name={FIELD.email}
          label={t("Email")}
          type="email"
          placeholder="you@studio.id"
          autoComplete="email"
          required
          className="flex-1"
          defaultValue={state.values[FIELD.email]}
          error={state.fieldErrors[FIELD.email]}
        />
        <SubmitButton
          pending={pending}
          pendingLabel={t("Sending…")}
          className="btn btn-secondary field-offset flex-none"
          name={FIELD.intent}
          value="send"
          formNoValidate
        >{t("Send OTP")}</SubmitButton>
      </div>

      <TextField
        id="reset-code"
        name={FIELD.otp}
        label={t("OTP code")}
        placeholder="000000"
        autoComplete="one-time-code"
        inputMode="numeric"
        mask={maskDigits}
        required
        maxLength={OTP_LENGTH}
        minLength={OTP_LENGTH}
        inputClassName="text-center text-[19px] tracking-[0.4em] tabular-nums"
        defaultValue={state.values[FIELD.otp]}
        error={state.fieldErrors[FIELD.otp]}
      />

      <SubmitButton
        pending={pending}
        pendingLabel={t("Checking…")}
        name={FIELD.intent}
        value="verify"
      >{t("Continue")}</SubmitButton>
    </form>
  );
}
