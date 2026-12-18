"use client";

import { useState } from "react";

import { FormBanner } from "@/components/auth/form-feedback";
import { SubmitButton } from "@/components/auth/submit-button";
import { useAppChrome } from "@/components/shell/app-chrome";
import { TextField } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { useFormSave } from "@/components/ui/use-form-save";
import { changePasswordAction } from "@/lib/auth/account-actions";
import {
  FIELD,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "@/lib/auth/fields";
import { useT } from "@/lib/i18n/client";

/** Settings → Security: the password row, and the form its button reveals. */
export function PasswordForm({ changed }: { readonly changed: string }) {
  const t = useT();
  const { showToast } = useAppChrome();
  const [isOpen, setOpen] = useState(false);
  const { state, isSaving, submit, clear } = useFormSave(
    changePasswordAction,
    (notice) => {
      setOpen(false);
      showToast(notice);
    },
  );

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center gap-3">
        <Icon name="lock" size={17} className="text-muted" />
        <div className="min-w-0 flex-1">
          <p className="text-row">{t("Password")}</p>
          <p className="text-meta text-muted truncate">{changed}</p>
        </div>
        <button
          type="button"
          className="btn btn-secondary text-note"
          aria-expanded={isOpen}
          onClick={() => {
            clear();
            setOpen((previous) => !previous);
          }}
        >
          {isOpen ? t("Close") : t("Change")}
        </button>
      </div>

      {isOpen ? (
        <form onSubmit={submit} className="flex flex-col gap-3">
          {state.error ? <FormBanner tone="error" message={state.error} /> : null}
          <TextField
            id="password-current"
            name={FIELD.currentPassword}
            label={t("Current password")}
            type="password"
            autoComplete="current-password"
            required
            maxLength={PASSWORD_MAX_LENGTH}
            error={state.fieldErrors[FIELD.currentPassword]}
          />
          <TextField
            id="password-new"
            name={FIELD.newPassword}
            label={t("New password")}
            type="password"
            autoComplete="new-password"
            placeholder={t("At least {PASSWORD_MIN_LENGTH} characters", { PASSWORD_MIN_LENGTH })}
            required
            minLength={PASSWORD_MIN_LENGTH}
            maxLength={PASSWORD_MAX_LENGTH}
            error={state.fieldErrors[FIELD.newPassword]}
          />
          <TextField
            id="password-confirm"
            name={FIELD.confirmNewPassword}
            label={t("Repeat the new password")}
            type="password"
            autoComplete="new-password"
            required
            maxLength={PASSWORD_MAX_LENGTH}
            error={state.fieldErrors[FIELD.confirmNewPassword]}
          />
          <p className="text-meta text-muted">{t("Every other device signed in to this account is signed out.")}</p>
          <SubmitButton
            pending={isSaving}
            pendingLabel={t("Changing…")}
            className="btn btn-primary self-start"
          >{t("Change password")}</SubmitButton>
        </form>
      ) : null}
    </div>
  );
}
