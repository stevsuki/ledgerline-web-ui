"use server";

import { revalidatePath } from "next/cache";
import QRCode from "qrcode";

import {
  beginTwoFactorSetup,
  disableTwoFactor,
  enableTwoFactor,
  forgetTrustedDevices,
  regenerateRecoveryCodes,
} from "@/lib/api/auth";
import { FIELD } from "@/lib/auth/fields";
import { failureState } from "@/lib/auth/form-state";
import { clearTrustedDevice, requireAccessToken } from "@/lib/auth/session";
import {
  TWO_FACTOR_INTENT,
  type TwoFactorPanelState,
} from "@/lib/auth/two-factor-state";
import type { ApiFailure } from "@/types/api";
import type { Translate } from "@/lib/i18n/translate";
import { getT } from "@/lib/i18n/server";

/** The Settings → Security two-factor panel: one action, one intent per button. */

const SETTINGS_PATH = "/settings";

/** QR codes render at this size, in pixels, before CSS scales them. */
const QR_SIZE = 200;

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/** Passwords are read untrimmed. */
function secret(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/** Keeps the current stage and its data; shows the failure on top. */
function failed(t: Translate, 
  previous: TwoFactorPanelState,
  failure: ApiFailure,
): TwoFactorPanelState {
  const state = failureState(t, failure);
  return {
    ...previous,
    error: state.error,
    notice: "",
    fieldErrors: state.fieldErrors,
  };
}

function settled(
  next: Partial<TwoFactorPanelState>,
): TwoFactorPanelState {
  return {
    stage: "idle",
    error: "",
    notice: "",
    fieldErrors: {},
    setup: null,
    recoveryCodes: [],
    ...next,
  };
}

export async function twoFactorAction(
  previous: TwoFactorPanelState,
  formData: FormData,
): Promise<TwoFactorPanelState> {
  const t = await getT();
  const accessToken = await requireAccessToken();

  switch (text(formData, FIELD.intent)) {
    case TWO_FACTOR_INTENT.setup: {
      const result = await beginTwoFactorSetup(
        accessToken,
        secret(formData, FIELD.password),
      );
      if (!result.ok) {
        return failed(t, previous, result.error);
      }
      const qrDataUrl = await QRCode.toDataURL(result.data.otpauthUri, {
        width: QR_SIZE,
        margin: 1,
      });
      return settled({
        stage: "scan",
        setup: { secret: result.data.secret, qrDataUrl },
      });
    }

    case TWO_FACTOR_INTENT.enable: {
      const result = await enableTwoFactor(accessToken, text(formData, FIELD.code));
      if (!result.ok) {
        return failed(t, previous, result.error);
      }
      revalidatePath(SETTINGS_PATH);
      return settled({
        stage: "codes",
        recoveryCodes: result.data,
        notice: "Two-factor authentication is on.",
      });
    }

    case TWO_FACTOR_INTENT.disable: {
      const result = await disableTwoFactor(accessToken, {
        password: secret(formData, FIELD.password),
        code: text(formData, FIELD.code),
      });
      if (!result.ok) {
        return failed(t, previous, result.error);
      }
      await clearTrustedDevice();
      revalidatePath(SETTINGS_PATH);
      return settled({ notice: "Two-factor authentication is off." });
    }

    case TWO_FACTOR_INTENT.regenerate: {
      const result = await regenerateRecoveryCodes(accessToken, {
        password: secret(formData, FIELD.password),
        code: text(formData, FIELD.code),
      });
      if (!result.ok) {
        return failed(t, previous, result.error);
      }
      revalidatePath(SETTINGS_PATH);
      return settled({
        stage: "codes",
        recoveryCodes: result.data,
        notice: "New recovery codes issued. The old ones no longer work.",
      });
    }

    case TWO_FACTOR_INTENT.forgetDevices: {
      const result = await forgetTrustedDevices(accessToken);
      if (!result.ok) {
        return failed(t, previous, result.error);
      }
      await clearTrustedDevice();
      revalidatePath(SETTINGS_PATH);
      return settled({
        notice: "Every remembered device will be asked for a code again.",
      });
    }

    default:
      // "Cancel" and "Done" both return to the resting panel.
      return settled({});
  }
}
