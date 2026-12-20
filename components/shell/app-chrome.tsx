"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

import { Icon } from "@/components/ui/icon";
import type { TransactionDraft, TransferDraft } from "@/types/ledger";

/** The two pieces of chrome any screen can reach: the toast and the slide-over. */

/**
 * What the ledger sheet is open on. A `null` draft is a blank form; a draft with
 * a blank id is a new record already filled in; one with an id is a correction.
 */
export type LedgerSheetTarget =
  | { readonly kind: "entry"; readonly draft: TransactionDraft | null; readonly isScan?: boolean }
  | { readonly kind: "transfer"; readonly draft: TransferDraft | null };

type AppChrome = {
  readonly showToast: (message: string) => void;
  /**
   * Opens the transaction sheet: on a blank form, or on the entry handed in.
   * One sheet serves both, so a field the add form can set is a field the
   * pencil can correct.
   */
  readonly openTransaction: (draft?: TransactionDraft) => void;
  /** The blank form with the receipt camera already open. */
  readonly openScan: () => void;
  /** The same sheet, opened on a transfer between two wallets. */
  readonly openTransfer: (draft?: TransferDraft) => void;
  readonly closeSheet: () => void;
  /** `null` while the sheet is shut. */
  readonly sheet: LedgerSheetTarget | null;
};

const AppChromeContext = createContext<AppChrome | null>(null);

type Toast = { readonly id: number; readonly message: string };

/** How long a confirmation stays up, matching the artboard's 2.8s timer. */
const TOAST_MS = 2800;

export function AppChromeProvider({
  children,
}: {
  readonly children: ReactNode;
}) {
  const [toast, setToast] = useState<Toast | null>(null);
  const [sheet, setSheet] = useState<LedgerSheetTarget | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const showToast = useCallback((message: string) => {
    // A new id remounts the toast, so a second message makes its own entrance.
    setToast((previous) => ({ id: (previous?.id ?? 0) + 1, message }));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), TOAST_MS);
  }, []);

  const openTransaction = useCallback((draft?: TransactionDraft) => {
    setSheet({ kind: "entry", draft: draft ?? null });
  }, []);

  const openScan = useCallback(() => {
    setSheet({ kind: "entry", draft: null, isScan: true });
  }, []);

  const openTransfer = useCallback((draft?: TransferDraft) => {
    setSheet({ kind: "transfer", draft: draft ?? null });
  }, []);

  const closeSheet = useCallback(() => setSheet(null), []);

  const value = useMemo(
    () => ({ showToast, openTransaction, openScan, openTransfer, closeSheet, sheet }),
    [showToast, openTransaction, openScan, openTransfer, closeSheet, sheet],
  );

  return (
    <AppChromeContext.Provider value={value}>
      {children}
      {toast ? <Toaster key={toast.id} message={toast.message} /> : null}
    </AppChromeContext.Provider>
  );
}

export function useAppChrome(): AppChrome {
  const context = useContext(AppChromeContext);
  if (!context) {
    throw new Error("useAppChrome must be used inside <AppChromeProvider>");
  }
  return context;
}

type ToastStyle = CSSProperties & { readonly "--toast-ms": string };

/** Its animation runs the whole of its life, so it leaves as it came. */
const TOAST_STYLE: ToastStyle = { "--toast-ms": `${TOAST_MS}ms` };

function Toaster({ message }: { readonly message: string }) {
  return (
    <output
      aria-live="polite"
      style={TOAST_STYLE}
      className="overlay-surface animate-toast fixed bottom-7 left-1/2 z-[80] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2.5 px-4 py-3 text-[13px]"
    >
      <span className="bg-income/15 text-income grid size-[22px] flex-none place-items-center rounded-full">
        <Icon name="check" size={13} />
      </span>
      <span>{message}</span>
    </output>
  );
}
