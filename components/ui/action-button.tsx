"use client";

import type { ReactNode } from "react";

import { useAppChrome } from "@/components/shell/app-chrome";
import { Icon } from "@/components/ui/icon";
import type { TransactionDraft, TransferDraft } from "@/types/ledger";
import { useT } from "@/lib/i18n/client";

/** Opens the shared add-transaction slide-over from anywhere in the app. */
export function OpenTransactionButton({
  className,
  children,
  label,
}: {
  readonly className: string;
  readonly children: ReactNode;
  readonly label?: string;
}) {
  const { openTransaction } = useAppChrome();

  return (
    <button
      type="button"
      className={className}
      aria-label={label}
      // Wrapped rather than passed straight through: the handler takes an
      // optional draft, and a click event is not one.
      onClick={() => openTransaction()}
    >
      {children}
    </button>
  );
}

/** The pencil on a ledger row. Icon-only, so it carries the entry's name. */
export function EditTransactionButton({
  draft,
  name,
}: {
  readonly draft: TransactionDraft;
  readonly name: string;
}) {
  const t = useT();
  const { openTransaction } = useAppChrome();

  return (
    <button
      type="button"
      aria-label={t("Edit {name}", { name })}
      className="btn btn-icon btn-row"
      onClick={() => openTransaction(draft)}
    >
      <Icon name="pencil" size={14} />
    </button>
  );
}

/** Opens the sheet on a copy of a row, dated now: the coffee bought every day. */
export function LogAgainButton({
  draft,
  name,
}: {
  readonly draft: TransactionDraft;
  readonly name: string;
}) {
  const t = useT();
  const { openTransaction } = useAppChrome();

  return (
    <button
      type="button"
      aria-label={t("Log {name} again", { name })}
      title={t("Log again")}
      className="btn btn-icon btn-row"
      onClick={() => openTransaction(draft)}
    >
      <Icon name="repeat" size={14} />
    </button>
  );
}

/** Opens the sheet on a transfer: a blank one, or the one handed in. */
export function TransferButton({
  draft,
  className,
  children,
  label,
}: {
  readonly draft?: TransferDraft;
  readonly className: string;
  readonly children: ReactNode;
  readonly label?: string;
}) {
  const { openTransfer } = useAppChrome();

  return (
    <button
      type="button"
      className={className}
      aria-label={label}
      onClick={() => openTransfer(draft)}
    >
      {children}
    </button>
  );
}

/** Opens the same sheet with the receipt camera already running. */
export function OpenScanButton({
  children,
  label,
  className,
}: {
  readonly children: ReactNode;
  readonly label: string;
  readonly className: string;
}) {
  const { openScan } = useAppChrome();

  return (
    <button type="button" aria-label={label} title={label} className={className} onClick={openScan}>
      {children}
    </button>
  );
}
