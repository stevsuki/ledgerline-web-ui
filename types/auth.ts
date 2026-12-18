import type { MenuNode } from "@/types/access";
import type { CurrencyCode } from "@/types/ledger";

/** The account model, mirroring `internal/domain` in `ledgerline-backend`. */

export const USER_ROLES = ["admin", "user"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = ["enabled", "disabled", "invited"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export type AuthUser = {
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
  readonly role: UserRole;
  readonly status: UserStatus;
  /** What this account's headline totals are stated in. */
  readonly baseCurrency: CurrencyCode;
  /** ISO time; the account's first password counts as a change. */
  readonly passwordChangedAt: string;
  readonly createdAt: string;
  readonly updatedAt: string;
};

/** The pair issued by `/auth/login` and `/auth/refresh`. */
export type AuthTokens = {
  readonly accessToken: string;
  readonly refreshToken: string;
  /** Lifetime of the access token in seconds. */
  readonly expiresIn: number;
};

/** `/auth/login` and `/auth/2fa/verify`: a session, or a second factor still owed. */
export type LoginOutcome =
  | {
      readonly kind: "signed-in";
      readonly tokens: AuthTokens;
      /** Set when "remember this device" was ticked on the code step. */
      readonly trustedDevice: TrustedDevice | null;
    }
  | {
      readonly kind: "two-factor";
      readonly challengeToken: string;
      readonly expiresIn: number;
    };

export type TrustedDevice = {
  readonly token: string;
  /** ISO time the backend stops honouring the token. */
  readonly expiresAt: string;
};

/** `GET /auth/2fa` */
export type TwoFactorStatus = {
  readonly enabled: boolean;
  readonly enabledAt: string | null;
  readonly recoveryCodesRemaining: number;
  readonly trustedDevices: number;
};

/** `POST /auth/2fa/setup` — shown once, while setup is pending. */
export type TwoFactorSetup = {
  readonly secret: string;
  readonly otpauthUri: string;
};

/** The short-lived grant `/auth/verify-otp` hands out once an OTP checks out. */
export type ResetGrant = {
  readonly resetToken: string;
  readonly expiresIn: number;
};

/** `/auth/me` — the account plus the sidebar its role may reach. */
export type Profile = {
  readonly user: AuthUser;
  readonly menus: readonly MenuNode[];
};
