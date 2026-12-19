import { parseMenus } from "@/lib/api/access";
import { apiRequest, withParsed, withoutData } from "@/lib/api/client";
import {
  isRecord,
  readBoolean,
  readEnum,
  readNumber,
  readString,
} from "@/lib/api/parse";
import { CURRENCY_ORDER } from "@/lib/wallet-fields";
import type { ApiResult } from "@/types/api";
import {
  USER_ROLES,
  USER_STATUSES,
  type AuthTokens,
  type AuthUser,
  type LoginOutcome,
  type Profile,
  type ResetGrant,
  type TwoFactorSetup,
  type TwoFactorStatus,
  type UserRole,
} from "@/types/auth";
import type { CurrencyCode } from "@/types/ledger";

/** The `/auth/*` endpoints the backend ships today, one function each. */

const AUTH = "/auth";

/* ── parsers ───────────────────────────────────────────────────────────── */

/** The role arrives as its display name from the RBAC table — `"Admin"`, `"User"`. */
function readRole(raw: Record<string, unknown>): UserRole {
  const name = readString(raw, "role")?.toLowerCase();
  return USER_ROLES.find((role) => role === name) ?? "user";
}

function parseUser(raw: unknown): AuthUser | null {
  if (!isRecord(raw)) {
    return null;
  }

  const id = readString(raw, "id");
  const email = readString(raw, "email");
  if (!id || !email) {
    return null;
  }

  return {
    id,
    email,
    fullName: readString(raw, "full_name") ?? email,
    role: readRole(raw),
    status: readEnum(raw, "status", USER_STATUSES, "enabled"),
    baseCurrency: readEnum(raw, "base_currency", CURRENCY_ORDER, "IDR"),
    passwordChangedAt: readString(raw, "password_changed_at") ?? "",
    createdAt: readString(raw, "created_at") ?? "",
    updatedAt: readString(raw, "updated_at") ?? "",
  };
}

/** `/auth/me` answers with a profile — `{ user, menus }` — not the account on its own. */
function parseProfile(raw: unknown): Profile | null {
  if (!isRecord(raw)) {
    return null;
  }

  const user = parseUser(raw.user);
  return user ? { user, menus: parseMenus(raw.menus) } : null;
}

function parseTokens(raw: unknown): AuthTokens | null {
  if (!isRecord(raw)) {
    return null;
  }

  const accessToken = readString(raw, "access_token");
  const refreshToken = readString(raw, "refresh_token");
  if (!accessToken || !refreshToken) {
    return null;
  }

  return {
    accessToken,
    refreshToken,
    expiresIn: readNumber(raw, "expires_in") ?? 0,
  };
}

/** A login answers with tokens, or with `two_factor_required` and a challenge. */
function parseLoginOutcome(raw: unknown): LoginOutcome | null {
  if (!isRecord(raw)) {
    return null;
  }

  if (readBoolean(raw, "two_factor_required")) {
    const challengeToken = readString(raw, "challenge_token");
    if (!challengeToken) {
      return null;
    }
    return {
      kind: "two-factor",
      challengeToken,
      expiresIn: readNumber(raw, "challenge_expires_in") ?? 0,
    };
  }

  const tokens = parseTokens(raw);
  if (!tokens) {
    return null;
  }

  const deviceToken = readString(raw, "trusted_device_token");
  return {
    kind: "signed-in",
    tokens,
    trustedDevice: deviceToken
      ? {
          token: deviceToken,
          expiresAt: readString(raw, "trusted_device_expires_at") ?? "",
        }
      : null,
  };
}

function parseTwoFactorStatus(raw: unknown): TwoFactorStatus | null {
  if (!isRecord(raw)) {
    return null;
  }
  return {
    enabled: readBoolean(raw, "enabled"),
    enabledAt: readString(raw, "enabled_at") ?? null,
    recoveryCodesRemaining: readNumber(raw, "recovery_codes_remaining") ?? 0,
    trustedDevices: readNumber(raw, "trusted_devices") ?? 0,
  };
}

function parseTwoFactorSetup(raw: unknown): TwoFactorSetup | null {
  if (!isRecord(raw)) {
    return null;
  }
  const secret = readString(raw, "secret");
  const otpauthUri = readString(raw, "otpauth_uri");
  return secret && otpauthUri ? { secret, otpauthUri } : null;
}

function parseRecoveryCodes(raw: unknown): readonly string[] | null {
  if (!isRecord(raw) || !Array.isArray(raw.recovery_codes)) {
    return null;
  }
  const codes = raw.recovery_codes.filter(
    (code): code is string => typeof code === "string",
  );
  return codes.length > 0 ? codes : null;
}

function parseResetGrant(raw: unknown): ResetGrant | null {
  if (!isRecord(raw)) {
    return null;
  }

  const resetToken = readString(raw, "reset_token");
  if (!resetToken) {
    return null;
  }

  return { resetToken, expiresIn: readNumber(raw, "expires_in") ?? 0 };
}

/* ── endpoints ─────────────────────────────────────────────────────────── */

export type RegisterInput = {
  readonly email: string;
  readonly fullName: string;
  readonly password: string;
  readonly baseCurrency: CurrencyCode;
};

/** POST /auth/register — creates the account; it does not sign anyone in. */
export async function registerAccount(
  input: RegisterInput,
): Promise<ApiResult<AuthUser>> {
  const result = await apiRequest({
    path: `${AUTH}/register`,
    method: "POST",
    body: {
      email: input.email,
      full_name: input.fullName,
      password: input.password,
      base_currency: input.baseCurrency,
    },
  });
  return withParsed(result, parseUser);
}

export type LoginInput = {
  readonly email: string;
  readonly password: string;
  /** From an earlier "remember this device"; lets the backend skip 2FA. */
  readonly trustedDeviceToken?: string;
};

/** POST /auth/login — a session, or a two-factor challenge. */
export async function login(input: LoginInput): Promise<ApiResult<LoginOutcome>> {
  const result = await apiRequest({
    path: `${AUTH}/login`,
    method: "POST",
    body: {
      email: input.email,
      password: input.password,
      ...(input.trustedDeviceToken
        ? { trusted_device_token: input.trustedDeviceToken }
        : {}),
    },
  });
  return withParsed(result, parseLoginOutcome);
}

export type VerifyTwoFactorInput = {
  readonly challengeToken: string;
  /** A 6-digit authenticator code or a recovery code. */
  readonly code: string;
  readonly rememberDevice: boolean;
};

/** POST /auth/2fa/verify — the second step of a sign-in. */
export async function verifyTwoFactor(
  input: VerifyTwoFactorInput,
): Promise<ApiResult<LoginOutcome>> {
  const result = await apiRequest({
    path: `${AUTH}/2fa/verify`,
    method: "POST",
    body: {
      challenge_token: input.challengeToken,
      code: input.code,
      remember_device: input.rememberDevice,
    },
  });
  return withParsed(result, parseLoginOutcome);
}

/* ── the signed-in account's own 2FA settings ──────────────────────────── */

/** GET /auth/2fa */
export async function fetchTwoFactorStatus(
  accessToken: string,
): Promise<ApiResult<TwoFactorStatus>> {
  const result = await apiRequest({
    path: `${AUTH}/2fa`,
    method: "GET",
    accessToken,
  });
  return withParsed(result, parseTwoFactorStatus);
}

/** POST /auth/2fa/setup — a new secret to scan; 2FA stays off until enabled. */
export async function beginTwoFactorSetup(
  accessToken: string,
  password: string,
): Promise<ApiResult<TwoFactorSetup>> {
  const result = await apiRequest({
    path: `${AUTH}/2fa/setup`,
    method: "POST",
    accessToken,
    body: { password },
  });
  return withParsed(result, parseTwoFactorSetup);
}

/** POST /auth/2fa/enable — answers with the recovery codes, shown once. */
export async function enableTwoFactor(
  accessToken: string,
  code: string,
): Promise<ApiResult<readonly string[]>> {
  const result = await apiRequest({
    path: `${AUTH}/2fa/enable`,
    method: "POST",
    accessToken,
    body: { code },
  });
  return withParsed(result, parseRecoveryCodes);
}

export type TwoFactorConfirmInput = {
  readonly password: string;
  readonly code: string;
};

/** POST /auth/2fa/disable */
export async function disableTwoFactor(
  accessToken: string,
  input: TwoFactorConfirmInput,
): Promise<ApiResult<null>> {
  return withoutData(
    await apiRequest({
      path: `${AUTH}/2fa/disable`,
      method: "POST",
      accessToken,
      body: { password: input.password, code: input.code },
    }),
  );
}

/** POST /auth/2fa/recovery-codes — every earlier code stops working. */
export async function regenerateRecoveryCodes(
  accessToken: string,
  input: TwoFactorConfirmInput,
): Promise<ApiResult<readonly string[]>> {
  const result = await apiRequest({
    path: `${AUTH}/2fa/recovery-codes`,
    method: "POST",
    accessToken,
    body: { password: input.password, code: input.code },
  });
  return withParsed(result, parseRecoveryCodes);
}

/** DELETE /auth/2fa/trusted-devices */
export async function forgetTrustedDevices(
  accessToken: string,
): Promise<ApiResult<null>> {
  return withoutData(
    await apiRequest({
      path: `${AUTH}/2fa/trusted-devices`,
      method: "DELETE",
      accessToken,
    }),
  );
}

/** Under the 25 seconds Vercel gives the proxy to start answering. */
const REFRESH_TIMEOUT_MS = 20_000;

/** POST /auth/refresh */
export async function refreshTokens(
  refreshToken: string,
): Promise<ApiResult<AuthTokens>> {
  const result = await apiRequest({
    path: `${AUTH}/refresh`,
    method: "POST",
    body: { refresh_token: refreshToken },
    timeoutMs: REFRESH_TIMEOUT_MS,
  });
  return withParsed(result, parseTokens);
}

/** GET /auth/me — the authority on who the caller is, and what they may see. */
export async function fetchProfile(
  accessToken: string,
): Promise<ApiResult<Profile>> {
  const result = await apiRequest({
    path: `${AUTH}/me`,
    method: "GET",
    accessToken,
  });
  return withParsed(result, parseProfile);
}

export type ProfileInput = {
  readonly fullName: string;
  readonly baseCurrency: CurrencyCode;
};

/** PATCH /auth/me — the signed-in account's own name and primary currency. */
export async function updateProfile(
  accessToken: string,
  input: ProfileInput,
): Promise<ApiResult<AuthUser>> {
  const result = await apiRequest({
    path: `${AUTH}/me`,
    method: "PATCH",
    accessToken,
    body: { full_name: input.fullName, base_currency: input.baseCurrency },
  });
  return withParsed(result, parseUser);
}

export type ChangePasswordInput = {
  readonly currentPassword: string;
  readonly newPassword: string;
  readonly confirmNewPassword: string;
};

/**
 * POST /auth/change-password — every session started before it ends, so it
 * answers with a fresh pair for the one that asked.
 */
export async function changePassword(
  accessToken: string,
  input: ChangePasswordInput,
): Promise<ApiResult<AuthTokens>> {
  const result = await apiRequest({
    path: `${AUTH}/change-password`,
    method: "POST",
    accessToken,
    body: {
      current_password: input.currentPassword,
      new_password: input.newPassword,
      confirm_new_password: input.confirmNewPassword,
    },
  });
  return withParsed(result, parseTokens);
}

/** POST /auth/forgot-password — sends the OTP. */
export async function requestPasswordOtp(
  email: string,
): Promise<ApiResult<null>> {
  return withoutData(
    await apiRequest({
      path: `${AUTH}/forgot-password`,
      method: "POST",
      body: { email },
    }),
  );
}

export type VerifyOtpInput = {
  readonly email: string;
  readonly otp: string;
};

/** POST /auth/verify-otp — trades a good OTP for the reset grant. */
export async function verifyPasswordOtp(
  input: VerifyOtpInput,
): Promise<ApiResult<ResetGrant>> {
  const result = await apiRequest({
    path: `${AUTH}/verify-otp`,
    method: "POST",
    body: { email: input.email, otp: input.otp },
  });
  return withParsed(result, parseResetGrant);
}

export type ResetPasswordInput = {
  readonly resetToken: string;
  readonly newPassword: string;
  readonly confirmNewPassword: string;
};

/** POST /auth/reset-password */
export async function resetPassword(
  input: ResetPasswordInput,
): Promise<ApiResult<null>> {
  return withoutData(
    await apiRequest({
      path: `${AUTH}/reset-password`,
      method: "POST",
      body: {
        reset_token: input.resetToken,
        new_password: input.newPassword,
        confirm_new_password: input.confirmNewPassword,
      },
    }),
  );
}
