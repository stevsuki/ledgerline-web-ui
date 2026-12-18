/**
 * The transfer form's names: the backend's own json tags, so a rejected save
 * lands on the field that caused it. The last four are the form's own — how the
 * figures were typed, and the two halves of the stamp.
 */
export const TRANSFER_FIELD = {
  id: "id",
  from: "from_wallet_id",
  to: "to_wallet_id",
  amountOut: "amount_out",
  amountIn: "amount_in",
  note: "note",
  currencyOut: "currency_out",
  currencyIn: "currency_in",
  date: "date",
  time: "time",
  exact: "occurred_exact",
} as const;

/** The backend's `TransferNoteMaxLength`. */
export const TRANSFER_NOTE_MAX_LENGTH = 255;
