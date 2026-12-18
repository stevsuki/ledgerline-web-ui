"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  login,
  registerAccount,
  requestPasswordOtp,
  resetPassword,
  verifyPasswordOtp,
  verifyTwoFactor,
} from "@/lib/api/auth";
import { FIELD, OTP_VALIDITY_LABEL } from "@/lib/auth/fields";
import {
  failureState,
  localFailureState,
  noticeState,
  type AuthFormState,
} from "@/lib/auth/form-state";
import {
  TWO_FACTOR_PATH,
  resetStepHref,
  safeReturnPath,
  signInHref,
} from "@/lib/auth/routes";
import {
  clearChallenge,
  clearResetGrant,
  endSession,
  readChallenge,
  readResetGrant,
  readTrustedDevice,
  saveChallenge,
  saveResetGrant,
  saveTrustedDevice,
  startSession,
} from "@/lib/auth/session";
import { parseCurrency } from "@/lib/wallet-fields";
import type { ApiErrorCode } from "@/types/api";
import type { Translate } from "@/lib/i18n/translate";
import { getT } from "@/lib/i18n/server";

/** Every auth mutation the UI can perform. */

/** A checkbox with no `value` posts this when it is ticked. */
const CHECKED = "on";

/** After a session change the whole tree is stale — nav, header, avatar. */
const ROOT_PATH = "/";

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/** Passwords are read untrimmed: trimming one would silently change it. */
function secret(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/* ── sign in ───────────────────────────────────────────────────────────── */

export async function signInAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const t = await getT();
  const email = text(formData, FIELD.email);
  const persistent = formData.get(FIELD.remember) === CHECKED;
  const returnTo = safeReturnPath(text(formData, FIELD.returnTo));

  const result = await login({
    email,
    password: secret(formData, FIELD.password),
    trustedDeviceToken: await readTrustedDevice(),
  });

  if (!result.ok) {
    return failureState(t, result.error, { [FIELD.email]: email });
  }

  if (result.data.kind === "two-factor") {
    await saveChallenge(
      { token: result.data.challengeToken, persistent, returnTo },
      result.data.expiresIn,
    );
    redirect(TWO_FACTOR_PATH);
  }

  await startSession(result.data.tokens, persistent);
  revalidatePath(ROOT_PATH, "layout");
  redirect(returnTo);
}

/* ── sign in, step two: the authenticator or recovery code ─────────────── */

/** On the code card a rejected challenge means "start over", not a lapsed session. */
const STALE_CHALLENGE: Partial<Readonly<Record<ApiErrorCode, string>>> = {
  AUTH_TOKEN_EXPIRED: "That sign-in took too long. Enter your password again.",
  AUTH_TOKEN_INVALID: "That sign-in is no longer valid. Enter your password again.",
};

export async function verifyTwoFactorAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const t = await getT();
  const challenge = await readChallenge();
  if (!challenge) {
    redirect(signInHref(undefined, "challenge-expired"));
  }

  const rememberDevice = formData.get(FIELD.rememberDevice) === CHECKED;
  const result = await verifyTwoFactor({
    challengeToken: challenge.token,
    code: text(formData, FIELD.code),
    rememberDevice,
  });

  if (!result.ok) {
    // A lock or a dead challenge ends this attempt; send them back to the password.
    if (
      result.error.code === "AUTH_TOKEN_EXPIRED" ||
      result.error.code === "AUTH_TOKEN_INVALID" ||
      result.error.code === "AUTH_ACCOUNT_LOCKED"
    ) {
      await clearChallenge();
    }
    return failureState(t, result.error, {}, STALE_CHALLENGE);
  }

  if (result.data.kind !== "signed-in") {
    return localFailureState(t("Something went wrong. Sign in again."), {});
  }

  await clearChallenge();
  if (result.data.trustedDevice) {
    await saveTrustedDevice(result.data.trustedDevice);
  }
  await startSession(result.data.tokens, challenge.persistent);
  revalidatePath(ROOT_PATH, "layout");
  redirect(safeReturnPath(challenge.returnTo));
}

/** "Use a different account" on the code card. */
export async function cancelTwoFactorAction(): Promise<void> {
  await clearChallenge();
  redirect(signInHref());
}

export async function signOutAction(): Promise<void> {
  await endSession();
  revalidatePath(ROOT_PATH, "layout");
  redirect(signInHref(undefined, "signed-out"));
}

/* ── register ──────────────────────────────────────────────────────────── */

export async function registerAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const t = await getT();
  const email = text(formData, FIELD.email);
  const fullName = text(formData, FIELD.fullName);
  const baseCurrency = parseCurrency(text(formData, FIELD.currency));
  const values = {
    [FIELD.email]: email,
    [FIELD.fullName]: fullName,
    [FIELD.currency]: baseCurrency,
  };

  // Checked on the server as well as in the browser.
  if (formData.get(FIELD.terms) !== CHECKED) {
    return localFailureState(
      t("You need to accept the terms before an account can be created."),
      { [FIELD.terms]: t("Required.") },
      values,
    );
  }

  const result = await registerAccount({
    email,
    fullName,
    password: secret(formData, FIELD.password),
    baseCurrency,
  });

  if (!result.ok) {
    return failureState(t, result.error, values);
  }

  // The backend returns the new user, not a token pair.
  redirect(signInHref(undefined, "registered"));
}

/* ── reset, leg one: claim the email, prove the OTP ────────────────────── */

const SEND_INTENT = "send";

async function sendOtpStep(t: Translate, formData: FormData): Promise<AuthFormState> {
  const email = text(formData, FIELD.email);
  const values = { [FIELD.email]: email };

  const result = await requestPasswordOtp(email);
  if (!result.ok) {
    return failureState(t, result.error, values);
  }

  return noticeState(
    t("Code sent to {email}. It expires in {validity}.", { email, validity: t(OTP_VALIDITY_LABEL) }),
    values,
  );
}

async function verifyOtpStep(t: Translate, formData: FormData): Promise<AuthFormState> {
  const email = text(formData, FIELD.email);
  const otp = text(formData, FIELD.otp);

  const result = await verifyPasswordOtp({ email, otp });
  if (!result.ok) {
    return failureState(t, result.error, {
      [FIELD.email]: email,
      [FIELD.otp]: otp,
    });
  }

  await saveResetGrant(result.data);
  redirect(resetStepHref("reset"));
}

/** One action for one card. The card carries both the email and the OTP. */
export async function resetRequestAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const t = await getT();
  if (text(formData, FIELD.intent) === SEND_INTENT) {
    return sendOtpStep(t, formData);
  }
  return verifyOtpStep(t, formData);
}

/**
 * On this card a rejected grant is a stale reset, not a lapsed session — the
 * token manager can reject it as either expired or invalid, so both are named.
 */
const STALE_RESET = "That reset is no longer valid. Request a new code to continue.";

const RESET_GRANT_MESSAGES: Partial<Readonly<Record<ApiErrorCode, string>>> = {
  AUTH_TOKEN_EXPIRED: STALE_RESET,
  AUTH_TOKEN_INVALID: STALE_RESET,
  UNAUTHORIZED: STALE_RESET,
};

/* ── reset, leg two: the new password ──────────────────────────────────── */

export async function updatePasswordAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const t = await getT();
  const newPassword = secret(formData, FIELD.newPassword);
  const confirmNewPassword = secret(formData, FIELD.confirmNewPassword);

  // Caught here rather than at the API.
  if (newPassword !== confirmNewPassword) {
    return localFailureState(t("The two passwords do not match."), {
      [FIELD.confirmNewPassword]: t("This does not match the new password."),
    });
  }

  const resetToken = await readResetGrant();
  if (!resetToken) {
    return localFailureState(
      t("That reset has expired. Request a new code to continue."),
      {},
    );
  }

  const result = await resetPassword({
    resetToken,
    newPassword,
    confirmNewPassword,
  });
  if (!result.ok) {
    return failureState(t, result.error, {}, RESET_GRANT_MESSAGES);
  }

  await clearResetGrant();
  redirect(signInHref(undefined, "password-updated"));
}
