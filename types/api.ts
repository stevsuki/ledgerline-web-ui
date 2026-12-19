/** The shapes the Go backend puts on the wire. */

/**
 * The backend's published catalogue, mirrored from `ERROR_CODES.md` — whose own
 * source is `internal/domain/error_codes.go`. `code` is the contract and the
 * only thing to branch on; `message` is for people and is never parsed.
 *
 * A code the backend adds later still arrives readable: it lands on `UNKNOWN`
 * and keeps the message the API sent with it.
 */
export const API_ERROR_CODES = [
  /* generic */
  "INTERNAL_ERROR",
  "VALIDATION_ERROR",
  "BAD_REQUEST",
  "INVALID_PARAM",
  "INVALID_INPUT",
  "NOT_FOUND",
  "CONFLICT",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "TOO_MANY_REQUESTS",
  "REQUEST_TIMEOUT",
  "ROUTE_NOT_FOUND",
  "METHOD_NOT_ALLOWED",
  "DB_UNAVAILABLE",

  /* auth */
  "AUTH_INVALID_CREDENTIALS",
  "AUTH_ACCOUNT_LOCKED",
  "AUTH_TOKEN_MISSING",
  "AUTH_TOKEN_INVALID",
  "AUTH_TOKEN_EXPIRED",
  "AUTH_INVALID_OTP",
  "AUTH_OTP_MAX_ATTEMPTS",
  "AUTH_RESET_REQUESTED_TOO_SOON",
  "AUTH_WRONG_PASSWORD",
  "AUTH_PASSWORD_UNCHANGED",
  "AUTH_2FA_INVALID_CODE",
  "AUTH_2FA_ALREADY_ENABLED",
  "AUTH_2FA_NOT_ENABLED",
  "AUTH_2FA_SETUP_REQUIRED",

  /* user */
  "USER_NOT_FOUND",
  "USER_EMAIL_TAKEN",
  "USER_INVALID_ROLE",
  "USER_INVALID_DATA",
  "USER_INVALID_CURRENCY",

  /* category */
  "CATEGORY_NOT_FOUND",
  "CATEGORY_NAME_TAKEN",
  "CATEGORY_INVALID_TYPE",
  "CATEGORY_INVALID_DATA",
  "CATEGORY_IN_USE",
  // In `internal/domain/error_codes.go` and not yet in `ERROR_CODES.md`, the
  // same drift the six `WALLET_*` codes are in.


  /* wallet */
  "WALLET_NOT_FOUND",
  "WALLET_NAME_TAKEN",
  "WALLET_INVALID_DATA",
  "WALLET_INVALID_TYPE",
  "WALLET_INVALID_CURRENCY",
  "WALLET_INVALID_CARD",

  /* budget */
  "BUDGET_NOT_FOUND",
  "BUDGET_CATEGORY_TAKEN",
  "BUDGET_INVALID_CATEGORY",
  "BUDGET_INVALID_CURRENCY",
  "BUDGET_INVALID_LIMIT",
  "BUDGET_INVALID_THRESHOLD",
  "BUDGET_INVALID_FIXED",

  /* transaction */
  "TRANSACTION_NOT_FOUND",
  "TRANSACTION_INVALID",
  "TRANSACTION_INVALID_DATA",
  "TRANSACTION_INVALID_TYPE",
  "TRANSACTION_INVALID_AMOUNT",
  "TRANSACTION_INVALID_WALLET",
  "TRANSACTION_INVALID_CATEGORY",
  "TRANSACTION_INVALID_CURRENCY",
  "TRANSACTION_CURRENCY_MISMATCH",
  "TRANSACTION_CATEGORY_MISMATCH",

  /* transfer */
  "TRANSFER_NOT_FOUND",
  "TRANSFER_INVALID_WALLET",
  "TRANSFER_SAME_WALLET",
  "TRANSFER_INVALID_AMOUNT",
  "TRANSFER_INVALID_DATA",

  /* import and export */
  "IMPORT_UNREADABLE",
  "IMPORT_TOO_LARGE",
  "IMPORT_INVALID_ROW",
  "EXPORT_TOO_LARGE",

  "RECURRING_NOT_FOUND",
  "RECURRING_INVALID_DATA",
  "RECURRING_INVALID_CATEGORY",
  "RECURRING_INVALID_WALLET",
  "RECURRING_INVALID_AMOUNT",
  "RECURRING_INVALID_FREQUENCY",
  "RECURRING_INVALID_DATE",
  "RECURRING_PAUSED",
  "RECURRING_AUTO_OVERDUE",
  "GOAL_NOT_FOUND",
  "GOAL_NAME_TAKEN",
  "GOAL_INVALID_DATA",
  "GOAL_INVALID_WALLET",
  "GOAL_INVALID_TARGET",
  "GOAL_INVALID_DATE",
  "GOAL_CURRENCY_LOCKED",
  "GOAL_INVALID_AMOUNT",
  "GOAL_INSUFFICIENT_SAVED",
  "GOAL_CONTRIBUTION_NOT_FOUND",

  /* debts */
  "DEBT_NOT_FOUND",
  "DEBT_INVALID_DATA",
  "DEBT_INVALID_DIRECTION",
  "DEBT_INVALID_WALLET",
  "DEBT_INVALID_AMOUNT",
  "DEBT_INVALID_DATE",
  "DEBT_CURRENCY_LOCKED",
  "DEBT_AMOUNT_BELOW_PAID",
  "DEBT_OVERPAID",
  "DEBT_PAYMENT_CURRENCY_MISMATCH",
  "DEBT_PAYMENT_NOT_FOUND",

  /* shared budget */
  "SHARED_BUDGET_NOT_FOUND",
  "SHARED_BUDGET_INVALID_DATA",
  "SHARED_INVALID_CURRENCY",
  "SHARED_OWNER_ONLY",
  "SHARED_OWNER_CANNOT_LEAVE",
  "SHARED_MEMBER_NOT_FOUND",
  "SHARED_MEMBER_EXISTS",
  "SHARED_INVALID_EMAIL",
  "SHARED_INVITE_SELF",
  "SHARED_INVITE_NOT_FOUND",
  "SHARED_CATEGORY_NOT_FOUND",
  "SHARED_CATEGORY_NAME_TAKEN",
  "SHARED_CATEGORY_INVALID_DATA",
  "SHARED_CATEGORY_INVALID_LIMIT",
  "SHARED_CATEGORY_IN_USE",
  "SHARED_ENTRY_NOT_FOUND",
  "SHARED_ENTRY_INVALID_KIND",
  "SHARED_ENTRY_INVALID_CATEGORY",
  "SHARED_ENTRY_INVALID_AMOUNT",
  "SHARED_ENTRY_INVALID_DATE",
  "SHARED_ENTRY_NOT_YOURS",

  /* role */
  "ROLE_NOT_FOUND",
  "ROLE_NAME_TAKEN",
  "ROLE_SYSTEM_IMMUTABLE",
  "ROLE_INVALID_MENU",
  "ROLE_INVALID_DATA",

  /* menu and audit log */
  "MENU_NOT_FOUND",
  "AUDIT_LOG_NOT_FOUND",

  /** The request never reached the API. */
  "UNREACHABLE",
  /** It answered, but not with a body this client recognises. */
  "UNREADABLE",
  /** It answered with a code released after this list was written. */
  "UNKNOWN",
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

/** One entry of the backend's `errors` array, keyed by the field's json tag. */
export type ApiFieldError = {
  readonly field: string;
  readonly message: string;
};

export type ApiMeta = {
  readonly page: number;
  readonly perPage: number;
  readonly totalItems: number;
  readonly totalPages: number;
};

export type ApiFailure = {
  readonly code: ApiErrorCode;
  readonly message: string;
  /** The HTTP status, or 0 when the request never completed. */
  readonly status: number;
  readonly fieldErrors: readonly ApiFieldError[];
  /** Matches `X-Request-ID` and the server log line. "" when none was sent. */
  readonly requestId: string;
  /** Seconds off the `Retry-After` header; 0 when the failure has no wait. */
  readonly retryAfterSeconds: number;
};

export type ApiResult<T> =
  | {
      readonly ok: true;
      readonly data: T;
      readonly message: string;
      readonly meta: ApiMeta | null;
    }
  | { readonly ok: false; readonly error: ApiFailure };
