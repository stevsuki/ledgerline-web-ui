"use client";

import { useActionState, useState } from "react";

import { FormFeedback } from "@/components/auth/form-feedback";
import { SubmitButton } from "@/components/auth/submit-button";
import { TextField } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { FIELD, OTP_LENGTH, PASSWORD_MAX_LENGTH } from "@/lib/auth/fields";
import { twoFactorAction } from "@/lib/auth/two-factor-actions";
import {
  IDLE_TWO_FACTOR_STATE,
  TWO_FACTOR_INTENT,
  type TwoFactorPanelState,
} from "@/lib/auth/two-factor-state";
import { maskDigits } from "@/lib/format";
import type { TwoFactorStatus } from "@/types/auth";
import { useT } from "@/lib/i18n/client";
import type { Translate } from "@/lib/i18n/translate";
import { formatShortDate, isoDayOf } from "@/lib/dates";
import { plural } from "@/lib/i18n/plural";

/** "On since 3 Sep 2026 · 9 recovery codes left · 1 remembered device" */
function summary(t: Translate, status: TwoFactorStatus): string {
  if (!status.enabled) {
    return t("Off. Add a code from an authenticator app to every sign-in.");
  }

  const parts: string[] = [];
  if (status.enabledAt) {
    const since = formatShortDate(t, isoDayOf(status.enabledAt));
    parts.push(t("On since {since}", { since }));
  } else {
    parts.push(t("On"));
  }
  parts.push(
    t("{codes} left", {
      codes: plural(t, status.recoveryCodesRemaining, "recovery code"),
    }),
  );
  if (status.trustedDevices > 0) {
    parts.push(
      plural(t, status.trustedDevices, "remembered device"),
    );
  }
  return parts.join(" · ");
}

function feedbackOf(state: TwoFactorPanelState) {
  return {
    error: state.error,
    notice: state.notice,
    fieldErrors: state.fieldErrors,
    values: {},
  };
}

function PasswordField({
  id,
  error,
}: {
  readonly id: string;
  readonly error?: string;
}) {
  const t = useT();
  return (
    <TextField
      id={id}
      name={FIELD.password}
      label={t("Current password")}
      type="password"
      autoComplete="current-password"
      required
      maxLength={PASSWORD_MAX_LENGTH}
      error={error}
    />
  );
}

function CodeField({
  id,
  label,
  error,
  allowRecovery,
}: {
  readonly id: string;
  readonly label: string;
  readonly error?: string;
  /** Recovery codes are letters as well as digits, so the digit mask must go. */
  readonly allowRecovery: boolean;
}) {
  const t = useT();
  return (
    <TextField
      id={id}
      name={FIELD.code}
      label={label}
      placeholder={allowRecovery ? t("000000 or ABCDE-FGHJK") : "000000"}
      autoComplete="one-time-code"
      inputMode={allowRecovery ? "text" : "numeric"}
      mask={allowRecovery ? undefined : maskDigits}
      required
      minLength={OTP_LENGTH}
      maxLength={allowRecovery ? 11 : OTP_LENGTH}
      inputClassName="tabular-nums tracking-[0.15em]"
      error={error}
    />
  );
}

function RecoveryCodes({ codes }: { readonly codes: readonly string[] }) {
  const t = useT();
  const [copied, setCopied] = useState(false);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-note text-muted">{t("Save these recovery codes somewhere safe. Each one signs you in once if you lose your phone. They will not be shown again.")}</p>
      <ul className="bg-surface grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-[var(--radius-control)] p-3.5 font-mono text-[13px] tabular-nums">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <button
        type="button"
        className="btn btn-secondary text-note self-start"
        onClick={() => {
          void navigator.clipboard.writeText(codes.join("\n")).then(() => {
            setCopied(true);
          });
        }}
      >
        <Icon name={copied ? "check" : "download"} size={14} />
        {copied ? t("Copied") : t("Copy codes")}
      </button>
    </div>
  );
}

/** Settings → Security: turn 2FA on, off, and look after its recovery codes. */
export function TwoFactorPanel({
  status,
}: {
  readonly status: TwoFactorStatus;
}) {
  const t = useT();
  const [state, formAction, pending] = useActionState(
    twoFactorAction,
    IDLE_TWO_FACTOR_STATE,
  );
  const [managing, setManaging] = useState(false);
  const errors = state.fieldErrors;

  return (
    <div className="border-divider flex flex-col gap-3.5 border-t pt-3.5">
      <div className="flex items-center gap-3">
        <Icon name="shield" size={17} className="text-muted" />
        <div className="min-w-0 flex-1">
          <p className="text-row">{t("Two-factor authentication")}</p>
          <p className="text-meta text-muted">{summary(t, status)}</p>
        </div>
        {status.enabled && state.stage === "idle" ? (
          <button
            type="button"
            className="btn btn-secondary text-note"
            aria-expanded={managing}
            onClick={() => setManaging((value) => !value)}
          >
            {managing ? t("Close") : t("Manage")}
          </button>
        ) : null}
      </div>

      <FormFeedback state={feedbackOf(state)} />

      {state.stage === "codes" ? (
        <form action={formAction} className="flex flex-col gap-3">
          <RecoveryCodes codes={state.recoveryCodes} />
          <SubmitButton
            pending={pending}
            pendingLabel={t("Closing…")}
            className="btn btn-primary self-start"
            name={FIELD.intent}
            value={TWO_FACTOR_INTENT.dismiss}
          >{t("I have saved them")}</SubmitButton>
        </form>
      ) : null}

      {state.stage === "scan" && state.setup ? (
        <form action={formAction} className="flex flex-col gap-3">
          <p className="text-note text-muted">{t("Scan this with Google Authenticator, Authy, 1Password or any authenticator app, then enter the 6-digit code it shows.")}</p>
          <div className="flex flex-wrap items-center gap-4">
            {/* A data URL built on the server from the otpauth link. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={state.setup.qrDataUrl}
              alt={t("QR code for your authenticator app")}
              width={160}
              height={160}
              className="rounded-[var(--radius-control)] bg-white p-1.5"
            />
            <div className="min-w-0 flex-1">
              <p className="text-meta text-muted">{t("Can't scan? Enter this key:")}</p>
              <p className="mt-1 font-mono text-[13px] break-all select-all">
                {state.setup.secret}
              </p>
            </div>
          </div>
          <CodeField
            id="two-factor-enable-code"
            label={t("Code from the app")}
            error={errors[FIELD.code]}
            allowRecovery={false}
          />
          <div className="flex gap-2">
            <SubmitButton
              pending={pending}
              pendingLabel={t("Turning on…")}
              className="btn btn-primary"
              name={FIELD.intent}
              value={TWO_FACTOR_INTENT.enable}
            >{t("Turn on")}</SubmitButton>
            <SubmitButton
              pending={pending}
              pendingLabel={t("Cancelling…")}
              className="btn btn-ghost"
              name={FIELD.intent}
              value={TWO_FACTOR_INTENT.dismiss}
              formNoValidate
            >{t("Cancel")}</SubmitButton>
          </div>
        </form>
      ) : null}

      {state.stage === "idle" && !status.enabled ? (
        <form action={formAction} className="flex flex-col gap-3">
          <PasswordField id="two-factor-setup-password" error={errors[FIELD.password]} />
          <SubmitButton
            pending={pending}
            pendingLabel={t("Preparing…")}
            className="btn btn-primary self-start"
            name={FIELD.intent}
            value={TWO_FACTOR_INTENT.setup}
          >{t("Set up two-factor")}</SubmitButton>
        </form>
      ) : null}

      {state.stage === "idle" && status.enabled && managing ? (
        <div className="flex flex-col gap-4">
          <form action={formAction} className="flex flex-col gap-3">
            <PasswordField id="two-factor-manage-password" error={errors[FIELD.password]} />
            <CodeField
              id="two-factor-manage-code"
              label={t("Authenticator or recovery code")}
              error={errors[FIELD.code]}
              allowRecovery
            />
            <div className="flex flex-wrap gap-2">
              <SubmitButton
                pending={pending}
                pendingLabel={t("Working…")}
                className="btn btn-secondary"
                name={FIELD.intent}
                value={TWO_FACTOR_INTENT.regenerate}
              >{t("New recovery codes")}</SubmitButton>
              <SubmitButton
                pending={pending}
                pendingLabel={t("Turning off…")}
                className="btn btn-secondary text-expense"
                name={FIELD.intent}
                value={TWO_FACTOR_INTENT.disable}
              >{t("Turn off")}</SubmitButton>
            </div>
          </form>

          {status.trustedDevices > 0 ? (
            <form action={formAction}>
              <SubmitButton
                pending={pending}
                pendingLabel={t("Forgetting…")}
                className="btn btn-ghost text-note"
                name={FIELD.intent}
                value={TWO_FACTOR_INTENT.forgetDevices}
              >{t("Forget remembered devices")}</SubmitButton>
            </form>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
