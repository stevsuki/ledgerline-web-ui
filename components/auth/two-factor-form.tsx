"use client";

import { useActionState, useState } from "react";

import { FormFeedback } from "@/components/auth/form-feedback";
import { SubmitButton } from "@/components/auth/submit-button";
import { TextField, ToggleRow } from "@/components/ui/form";
import { cancelTwoFactorAction, verifyTwoFactorAction } from "@/lib/auth/actions";
import { FIELD, OTP_LENGTH, RECOVERY_CODE_LENGTH } from "@/lib/auth/fields";
import { IDLE_AUTH_STATE } from "@/lib/auth/form-state";
import { maskDigits } from "@/lib/format";
import { useT } from "@/lib/i18n/client";

/** The code card: an authenticator code, or a recovery code when the phone is gone. */
export function TwoFactorForm() {
  const t = useT();
  const [state, formAction, pending] = useActionState(
    verifyTwoFactorAction,
    IDLE_AUTH_STATE,
  );
  const [useRecovery, setUseRecovery] = useState(false);

  return (
    <div className="flex flex-col gap-3">
      <form action={formAction} className="flex flex-col gap-3">
        <FormFeedback state={state} />

        {useRecovery ? (
          <TextField
            key="recovery"
            id="two-factor-recovery"
            name={FIELD.code}
            label={t("Recovery code")}
            placeholder="ABCDE-FGHJK"
            autoComplete="off"
            required
            maxLength={RECOVERY_CODE_LENGTH}
            inputClassName="text-center text-[17px] tracking-[0.2em] uppercase"
            error={state.fieldErrors[FIELD.code]}
          />
        ) : (
          <TextField
            key="totp"
            id="two-factor-code"
            name={FIELD.code}
            label={t("Authentication code")}
            placeholder="000000"
            autoComplete="one-time-code"
            inputMode="numeric"
            mask={maskDigits}
            required
            minLength={OTP_LENGTH}
            maxLength={OTP_LENGTH}
            inputClassName="text-center text-[19px] tracking-[0.4em] tabular-nums"
            error={state.fieldErrors[FIELD.code]}
          />
        )}

        <ToggleRow
          id="two-factor-remember"
          name={FIELD.rememberDevice}
          label={t("Remember this device for 30 days")}
          labelFirst={false}
        />

        <SubmitButton pending={pending} pendingLabel={t("Checking…")}>{t("Verify")}</SubmitButton>
      </form>

      <div className="flex items-center justify-between">
        <button
          type="button"
          className="btn btn-ghost text-note"
          onClick={() => setUseRecovery((value) => !value)}
        >
          {useRecovery ? t("Use authenticator code") : t("Use a recovery code")}
        </button>
        <form action={cancelTwoFactorAction}>
          <button type="submit" className="btn btn-ghost text-note">{t("Back to sign in")}</button>
        </form>
      </div>
    </div>
  );
}
