"use server";

import { revalidatePath } from "next/cache";

import { changePassword, updateProfile } from "@/lib/api/auth";
import { FIELD } from "@/lib/auth/fields";
import {
  failureState,
  localFailureState,
  noticeState,
  type AuthFormState,
} from "@/lib/auth/form-state";
import {
  isPersistentSession,
  requireAccessToken,
  startSession,
} from "@/lib/auth/session";
import { parseCurrency } from "@/lib/wallet-fields";
import { getT } from "@/lib/i18n/server";

/** What a person changes about their own account, from Settings. */

/** The name is in the header and the currency is under every total. */
const ROOT_PATH = "/";

const CHECK_FIELDS = "Check the highlighted fields and try again.";
const CONFIRM_ERROR = "This does not match the new password.";

/** Passwords are read untrimmed: trimming one would silently change it. */
function raw(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function updateProfileAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const t = await getT();
  const result = await updateProfile(await requireAccessToken(), {
    fullName: raw(formData, FIELD.fullName).trim(),
    baseCurrency: parseCurrency(raw(formData, FIELD.currency)),
  });
  if (!result.ok) {
    return failureState(t, result.error);
  }

  revalidatePath(ROOT_PATH, "layout");
  return noticeState(t("Profile saved"));
}

/**
 * Every session started under the old password ends, this one included, so the
 * fresh pair the API answers with replaces it before the next request leaves.
 */
export async function changePasswordAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const t = await getT();
  const newPassword = raw(formData, FIELD.newPassword);
  const confirmNewPassword = raw(formData, FIELD.confirmNewPassword);
  if (newPassword !== confirmNewPassword) {
    return localFailureState(t(CHECK_FIELDS), {
      [FIELD.confirmNewPassword]: t(CONFIRM_ERROR),
    });
  }

  const result = await changePassword(await requireAccessToken(), {
    currentPassword: raw(formData, FIELD.currentPassword),
    newPassword,
    confirmNewPassword,
  });
  if (!result.ok) {
    return failureState(t, result.error);
  }

  await startSession(result.data, await isPersistentSession());
  revalidatePath(ROOT_PATH, "layout");
  return noticeState(t("Password changed. Other devices have been signed out."));
}
