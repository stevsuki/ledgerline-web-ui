"use client";

import { currencyPrefix, maskFigure } from "@/lib/format";
import { applyMask } from "@/lib/input-mask";
import type { CurrencyCode } from "@/types/ledger";

/** The figure a sheet is opened to type, at the weight it deserves. */
export function AmountField({
  name,
  label,
  currency,
  value,
  onChange,
  error,
  shortcuts = [],
}: {
  readonly name: string;
  readonly label: string;
  /** Shapes the figure as it is typed, and names it in front. */
  readonly currency: CurrencyCode;
  readonly value: string;
  readonly onChange: (next: string) => void;
  readonly error?: string;
  /** Figures one tap away, already shaped for this currency. */
  readonly shortcuts?: readonly string[];
}) {
  const prefix = currencyPrefix(currency);
  const errorId = `${name}-error`;

  return (
    <div>
      <span className="panel-kicker">{label}</span>
      <div className="border-divider mt-2 flex min-w-0 items-baseline gap-2 border-b pb-2.5">
        <span className="text-muted text-base">{prefix}</span>
        <input
          data-autofocus
          name={name}
          aria-label={label}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(event) =>
            onChange(
              applyMask(event.target, (text) => maskFigure(text, currency)),
            )
          }
          className="min-w-0 flex-1 bg-transparent font-[family-name:var(--font-heading)] text-[30px] font-semibold tracking-[-0.03em] tabular-nums outline-none"
        />
      </div>
      {error ? (
        <p id={errorId} className="text-expense text-meta mt-1.5">
          {error}
        </p>
      ) : null}
      {shortcuts.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {shortcuts.map((figure) => (
            <button
              key={figure}
              type="button"
              className="btn btn-secondary text-note"
              onClick={() => onChange(figure)}
            >
              {prefix}
              {figure}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
