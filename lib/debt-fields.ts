/** The debt form's contract: every name is the backend's own json tag. */
export const DEBT_FIELD = {
  id: "id",
  direction: "direction",
  counterparty: "counterparty",
  wallet: "wallet_id",
  amount: "amount",
  occurredOn: "occurred_on",
  dueDate: "due_date",
  note: "note",
  /** The form's own: the picked wallet's currency, which every amount is read in. */
  currency: "currency",
  /** The payment sheet's own. */
  paidOn: "paid_on",
} as const;

/** `payable`: borrowed, so this account owes it. `receivable`: lent, so it is owed back. */
export const DEBT_DIRECTIONS = ["payable", "receivable"] as const;
export type DebtDirection = (typeof DEBT_DIRECTIONS)[number];

export function parseDebtDirection(value: string): DebtDirection {
  return value === "receivable" ? "receivable" : "payable";
}

export const DEBT_STATUSES = ["settled", "overdue", "due_soon", "open"] as const;
export type DebtStatus = (typeof DEBT_STATUSES)[number];

export const DEBT_COUNTERPARTY_MAX_LENGTH = 100;
export const DEBT_NOTE_MAX_LENGTH = 255;
