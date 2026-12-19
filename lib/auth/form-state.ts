import type { ApiErrorCode, ApiFailure } from "@/types/api";
import type { Translate } from "@/lib/i18n/translate";

/** What an auth Server Action hands back to its form. */
export type AuthFormState = {
  /** A form-level failure, or "" when there is none. */
  readonly error: string;
  /** A form-level confirmation, e.g. after the OTP has gone out. */
  readonly notice: string;
  /** Backend validation errors, keyed by the input's `name`. */
  readonly fieldErrors: Readonly<Record<string, string>>;
  /** The non-secret values that were submitted. */
  readonly values: Readonly<Record<string, string>>;
};

export const IDLE_AUTH_STATE: AuthFormState = {
  error: "",
  notice: "",
  fieldErrors: {},
  values: {},
};

/** Shared by every code that means "the fields tell you what is wrong". */
const CHECK_FIELDS = "Check the highlighted fields and try again.";

/** A session that has to be started again, whichever way it ended. */
const SESSION_OVER = "Your session has ended. Sign in again.";

/**
 * Wording for the failures a person actually meets, keyed by the backend's
 * code. A code with no entry here falls through to the message the API sent,
 * which is written to be safe to show.
 */
const MESSAGE_BY_CODE: Partial<Readonly<Record<ApiErrorCode, string>>> = {
  /* auth */
  AUTH_INVALID_CREDENTIALS: "That email and password do not match an account.",
  AUTH_INVALID_OTP:
    "That code is not valid or has expired. Check it, or request a new one.",
  AUTH_WRONG_PASSWORD: "That password is not right.",
  AUTH_PASSWORD_UNCHANGED: "Pick a password you are not already using.",
  AUTH_2FA_INVALID_CODE:
    "That code is not right. Use the current code from your authenticator app, or an unused recovery code.",
  AUTH_2FA_ALREADY_ENABLED: "Two-factor authentication is already on.",
  AUTH_2FA_NOT_ENABLED: "Two-factor authentication is not on for this account.",
  AUTH_2FA_SETUP_REQUIRED: "Start the setup again to get a new code to scan.",
  AUTH_OTP_MAX_ATTEMPTS:
    "Too many attempts on that code. Request a new one to continue.",
  AUTH_TOKEN_MISSING: SESSION_OVER,
  AUTH_TOKEN_EXPIRED: SESSION_OVER,
  AUTH_TOKEN_INVALID: "Your session is no longer valid. Sign in again.",
  UNAUTHORIZED: SESSION_OVER,
  FORBIDDEN: "Your role is not allowed to do that.",

  /* the access editors */
  USER_EMAIL_TAKEN: "An account with that email already exists.",
  USER_INVALID_ROLE: "Pick a role that still exists, then save again.",
  USER_INVALID_DATA: CHECK_FIELDS,
  USER_INVALID_CURRENCY: "Pick one of the currencies offered.",
  ROLE_NAME_TAKEN: "A role with that name already exists.",
  ROLE_SYSTEM_IMMUTABLE: "That is a built-in role and cannot be changed.",
  ROLE_INVALID_MENU: "One of the selected menus no longer exists. Reload the page.",
  ROLE_INVALID_DATA: CHECK_FIELDS,

  /* the category editor */
  CATEGORY_NAME_TAKEN: "A category already goes by that name.",
  CATEGORY_NOT_FOUND: "That category no longer exists. Reload the page.",
  CATEGORY_INVALID_TYPE: "A category is either income or expense.",
  CATEGORY_INVALID_DATA: CHECK_FIELDS,
  // CATEGORY_IN_USE is deliberately absent: the backend names which of the two
  // is holding the category — a budget, or transactions — and that is the part
  // worth reading. An entry here would replace it with something vaguer.

  /* the wallet editor */
  WALLET_NAME_TAKEN: "A wallet with that name already exists.",
  WALLET_NOT_FOUND: "That wallet no longer exists. Reload the page.",
  WALLET_INVALID_TYPE: "Pick one of the wallet types offered.",
  WALLET_INVALID_CURRENCY: "Pick one of the currencies offered.",
  WALLET_INVALID_CARD:
    "A credit limit and a statement day belong to a credit card only.",
  WALLET_INVALID_DATA: CHECK_FIELDS,

  /* the budget editor */
  BUDGET_NOT_FOUND: "That budget no longer exists. Reload the page.",
  BUDGET_CATEGORY_TAKEN:
    "That category already has a budget. Edit that one instead.",
  BUDGET_INVALID_CATEGORY:
    "A budget can only limit one of your own spending categories.",
  BUDGET_INVALID_CURRENCY: "Pick one of the currencies offered.",
  BUDGET_INVALID_LIMIT: "Enter the monthly limit as a number above zero.",
  BUDGET_INVALID_THRESHOLD:
    "Enter a whole percentage between 1 and 100.",
  BUDGET_INVALID_FIXED:
    "A fixed payment is reported only when it goes over its whole limit.",

  /* the add-transaction sheet */
  TRANSACTION_NOT_FOUND: "That transaction no longer exists. Reload the page.",
  TRANSACTION_INVALID_DATA: CHECK_FIELDS,
  TRANSACTION_INVALID_TYPE: "Pick either money in or money out.",
  TRANSACTION_INVALID_AMOUNT: "Enter the amount as a number above zero.",
  TRANSACTION_INVALID_WALLET: "Pick one of your own wallets.",
  TRANSACTION_INVALID_CATEGORY: "Pick one of your own categories.",
  TRANSACTION_INVALID_CURRENCY: "Pick one of the currencies offered.",
  TRANSACTION_CURRENCY_MISMATCH:
    "That wallet is kept in another currency, so it cannot hold this entry.",
  TRANSACTION_CATEGORY_MISMATCH:
    "Money in needs an income category, and money out a spending one.",

  /* the same sheet, moving money between two wallets */
  TRANSFER_NOT_FOUND: "That transfer no longer exists. Reload the page.",
  TRANSFER_INVALID_WALLET: "Pick two of your own wallets.",
  TRANSFER_SAME_WALLET: "Pick two different wallets.",
  TRANSFER_INVALID_AMOUNT: "Enter the amount as a number above zero.",
  TRANSFER_INVALID_DATA: CHECK_FIELDS,

  /* importing a statement */
  IMPORT_UNREADABLE:
    "That file has no rows to read. Export the statement as CSV and try again.",
  // IMPORT_TOO_LARGE, IMPORT_INVALID_ROW and EXPORT_TOO_LARGE are deliberately
  // absent: each message names the count or the row, which is what to act on.

  /* the recurring editor */
  RECURRING_NOT_FOUND: "That recurring item no longer exists. Reload the page.",
  RECURRING_INVALID_DATA: CHECK_FIELDS,
  RECURRING_INVALID_CATEGORY: "Pick one of your own spending categories.",
  RECURRING_INVALID_WALLET: "Pick one of your own wallets.",
  RECURRING_INVALID_AMOUNT: "Enter the amount as a number above zero.",
  RECURRING_INVALID_FREQUENCY: "Pick one of the frequencies offered.",
  RECURRING_INVALID_DATE: "Pick the date this is next due.",
  RECURRING_PAUSED: "Resume this item before recording a payment for it.",
  RECURRING_AUTO_OVERDUE:
    "An automatic item must next fall due today or later. Pick a new date, or record the overdue payment first.",

  /* the goal editor */
  GOAL_NOT_FOUND: "That goal no longer exists. Reload the page.",
  GOAL_NAME_TAKEN: "You already have a goal by that name.",
  GOAL_INVALID_DATA: CHECK_FIELDS,
  GOAL_INVALID_WALLET: "Pick one of your own wallets.",
  GOAL_INVALID_TARGET: "Enter the target as a number above zero.",
  GOAL_INVALID_DATE: "Pick a date that is not in the past.",
  GOAL_CURRENCY_LOCKED:
    "This goal already holds money in its currency. Pick a wallet in the same currency.",
  GOAL_INVALID_AMOUNT: "Enter the amount as a number above zero.",
  // GOAL_INSUFFICIENT_SAVED is deliberately absent: the backend's message names
  // what the goal holds, which is the figure the person needs to correct it.
  GOAL_CONTRIBUTION_NOT_FOUND: "That entry was already removed. Reload the page.",

  /* the debt editor */
  DEBT_NOT_FOUND: "That debt no longer exists. Reload the page.",
  DEBT_INVALID_DATA: CHECK_FIELDS,
  DEBT_INVALID_DIRECTION: "Pick whether you borrowed or lent this money.",
  DEBT_INVALID_WALLET: "Pick one of your own wallets.",
  DEBT_INVALID_AMOUNT: "Enter the amount as a number above zero.",
  DEBT_INVALID_DATE: "A due date or a payment cannot come before the debt itself.",
  DEBT_CURRENCY_LOCKED:
    "This debt already has payments in its currency. Pick a wallet in the same currency.",
  DEBT_PAYMENT_CURRENCY_MISMATCH:
    "That wallet is kept in another currency than this debt. Pick one in the same currency.",
  DEBT_PAYMENT_NOT_FOUND: "That payment was already removed. Reload the page.",
  // DEBT_OVERPAID and DEBT_AMOUNT_BELOW_PAID are deliberately absent: the
  // backend's message names what is still owed, or already paid, which is the
  // figure the person needs to correct it.

  /* the shared budget */
  SHARED_BUDGET_NOT_FOUND:
    "That shared budget no longer exists, or you are no longer on it. Reload the page.",
  SHARED_BUDGET_INVALID_DATA: CHECK_FIELDS,
  SHARED_INVALID_CURRENCY: "Pick one of the currencies offered.",
  SHARED_OWNER_ONLY: "Only the owner of this shared budget can do that.",
  SHARED_OWNER_CANNOT_LEAVE:
    "The owner cannot leave a shared budget. Delete it instead.",
  SHARED_MEMBER_NOT_FOUND: "That person is no longer on this budget. Reload the page.",
  SHARED_MEMBER_EXISTS: "That person is already on this budget or already invited.",
  SHARED_INVALID_EMAIL: "Enter a valid email address.",
  SHARED_INVITE_SELF: "You are already on this budget.",
  SHARED_INVITE_NOT_FOUND:
    "That invitation is no longer open. It may have been withdrawn.",
  SHARED_CATEGORY_NOT_FOUND: "That category no longer exists. Reload the page.",
  SHARED_CATEGORY_NAME_TAKEN: "This budget already has a category by that name.",
  SHARED_CATEGORY_INVALID_DATA: CHECK_FIELDS,
  SHARED_CATEGORY_INVALID_LIMIT: "Enter the monthly limit as a number above zero.",
  // SHARED_CATEGORY_IN_USE is deliberately absent: the backend's message says
  // how many expenses are holding the category, which is what to act on.
  SHARED_ENTRY_NOT_FOUND: "That entry was already removed. Reload the page.",
  SHARED_ENTRY_INVALID_KIND: "Pick either money in or spent.",
  SHARED_ENTRY_INVALID_CATEGORY: "Pick one of this budget's categories.",
  SHARED_ENTRY_INVALID_AMOUNT: "Enter the amount as a number above zero.",
  SHARED_ENTRY_INVALID_DATE: "Pick a date that is not in the future.",
  SHARED_ENTRY_NOT_YOURS:
    "Only the person who recorded this entry, or the owner, can remove it.",

  /* generic */
  VALIDATION_ERROR: CHECK_FIELDS,
  INVALID_INPUT: CHECK_FIELDS,
  INVALID_PARAM: "That address is not valid. Go back and try again.",
  CONFLICT: "That already exists.",
  NOT_FOUND: "That record no longer exists. Reload the page.",
  USER_NOT_FOUND: "That account no longer exists. Reload the page.",
  ROLE_NOT_FOUND: "That role no longer exists. Reload the page.",
  REQUEST_TIMEOUT: "The server took too long to answer. Try again.",
  DB_UNAVAILABLE: "The service is briefly unavailable. Try again shortly.",
  INTERNAL_ERROR: "Something went wrong on our side. Try again in a moment.",
  UNREADABLE: "The API answered in a way we did not expect. Try again.",
};

/**
 * Codes the backend answers with a `Retry-After`. Each is the sentence up to
 * the wait, so the real remaining time finishes it.
 */
const WAIT_LEAD: Partial<Readonly<Record<ApiErrorCode, string>>> = {
  AUTH_ACCOUNT_LOCKED: "Too many failed sign-ins. This account is locked, try",
  AUTH_RESET_REQUESTED_TOO_SOON: "A code was just sent. Ask for another",
  TOO_MANY_REQUESTS: "Too many requests. Try again",
};

const SECONDS_PER_MINUTE = 60;

/** "in 45 seconds" / "in about 4 minutes" / "in a moment" when none was given. */
function formatWait(t: Translate, seconds: number): string {
  if (seconds <= 0) {
    return t("in a moment");
  }
  if (seconds < SECONDS_PER_MINUTE) {
    return t("in {seconds} seconds", { seconds });
  }

  const minutes = Math.ceil(seconds / SECONDS_PER_MINUTE);
  return minutes === 1 ? t("in about a minute") : t("in about {minutes} minutes", { minutes });
}

/**
 * The backend repeats the log's request id in the error body so one screenshot
 * finds the line. Worth showing only when the fault was on their side.
 */
function withReference(t: Translate, message: string, requestId: string): string {
  return requestId ? t("{message} Reference {requestId}.", { message, requestId }) : message;
}

function messageFor(t: Translate, 
  failure: ApiFailure,
  overrides: Partial<Readonly<Record<ApiErrorCode, string>>>,
): string {
  const override = overrides[failure.code];
  if (override) {
    return t(override);
  }

  const lead = WAIT_LEAD[failure.code];
  if (lead) {
    return `${t(lead)} ${formatWait(t, failure.retryAfterSeconds)}.`;
  }

  const known = t(MESSAGE_BY_CODE[failure.code] ?? failure.message);
  return failure.code === "INTERNAL_ERROR"
    ? withReference(t, known, failure.requestId)
    : known;
}

function fieldErrorsOf(t: Translate, failure: ApiFailure): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const entry of failure.fieldErrors) {
    errors[entry.field] = t(entry.message);
  }
  return errors;
}

/** A rejected read, as the sentence a screen prints in its panel. */
export function errorText(t: Translate, failure: ApiFailure): string {
  return messageFor(t, failure, {});
}

/** Turns a rejected API call into the state its form renders. */
export function failureState(t: Translate, 
  failure: ApiFailure,
  values: Readonly<Record<string, string>> = {},
  overrides: Partial<Readonly<Record<ApiErrorCode, string>>> = {},
): AuthFormState {
  return {
    error: messageFor(t, failure, overrides),
    notice: "",
    fieldErrors: fieldErrorsOf(t, failure),
    values,
  };
}

/** A failure the form found itself, before the API was ever called. */
export function localFailureState(
  error: string,
  fieldErrors: Readonly<Record<string, string>>,
  values: Readonly<Record<string, string>> = {},
): AuthFormState {
  return { error, notice: "", fieldErrors, values };
}

/** A step that succeeded but keeps the user on the same form. */
export function noticeState(
  notice: string,
  values: Readonly<Record<string, string>> = {},
): AuthFormState {
  return { error: "", notice, fieldErrors: {}, values };
}
