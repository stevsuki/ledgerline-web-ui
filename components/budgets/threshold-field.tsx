"use client";

import { useId, useState } from "react";

import {
  BUDGET_FIELD,
  CUSTOM_THRESHOLD,
  THRESHOLD_PRESETS,
} from "@/lib/budget-fields";
import {
  formatMoney,
  formatPercent,
  maskDigits,
  parseFigure,
  parsePercent,
} from "@/lib/format";
import { applyMask } from "@/lib/input-mask";
import { cx } from "@/lib/tone";
import type { CurrencyCode } from "@/types/ledger";
import type { Translate } from "@/lib/i18n/translate";
import { useT } from "@/lib/i18n/client";

/**
 * "Notify me at" — three one-tap thresholds and a way past them.
 *
 * The artboard offered exactly three fixed percentages, one of which nothing
 * used and none of which could reach the 75% a budget was already set to. The
 * presets stay, because one tap is the common case; Custom reveals a field for
 * everything else, the same way a card's extra fields appear only for a card.
 *
 * The presets post `alert_threshold` themselves, so the three common answers
 * still work with JavaScript off. Custom is the only path that needs it.
 */

const CUSTOM_LABEL = "Custom";
/** A threshold is 1-100. */
const PERCENT_DIGITS = 3;

export function ThresholdField({
  defaultThreshold,
  defaultIsCustom,
  limitText,
  currency,
  carriedOver,
  error,
}: {
  /** A whole percentage, e.g. "80". */
  readonly defaultThreshold: string;
  readonly defaultIsCustom: boolean;
  /** What the limit field currently holds, so the note can price the alert. */
  readonly limitText: string;
  readonly currency: CurrencyCode;
  /** What a rollover budget carried into this cycle; 0 when it carried nothing. */
  readonly carriedOver: number;
  readonly error?: string;
}) {
  const t = useT();
  const groupId = useId();
  const customId = `${groupId}-custom`;
  const noteId = `${groupId}-note`;

  const [isCustom, setCustom] = useState(defaultIsCustom);
  const [custom, setCustomValue] = useState(defaultIsCustom ? defaultThreshold : "");
  const [preset, setPreset] = useState(defaultIsCustom ? "" : defaultThreshold);

  const threshold = isCustom ? custom : preset;

  return (
    <fieldset className="field">
      <legend>{t("Notify me at")}</legend>

      <div className="seg w-full">
        {THRESHOLD_PRESETS.map((ratio) => {
          const value = String(Math.round(ratio * 100));
          return (
            <label key={value} className="seg-opt flex-1 justify-center">
              <input
                type="radio"
                name={BUDGET_FIELD.threshold}
                value={value}
                checked={!isCustom && preset === value}
                onChange={() => {
                  setCustom(false);
                  setPreset(value);
                }}
              />
              {formatPercent(ratio)}
            </label>
          );
        })}

        <label className="seg-opt flex-1 justify-center">
          <input
            type="radio"
            name={BUDGET_FIELD.threshold}
            value={CUSTOM_THRESHOLD}
            checked={isCustom}
            onChange={() => setCustom(true)}
            aria-controls={isCustom ? customId : undefined}
          />
          {t(CUSTOM_LABEL)}
        </label>
      </div>

      {isCustom ? (
        <div
          id={customId}
          className={cx(
            "inset mt-2 flex min-h-[38px] items-center gap-2 px-2.5",
            error && "border-expense",
          )}
        >
          <input
            id={`${customId}-input`}
            name={BUDGET_FIELD.thresholdCustom}
            value={custom}
            onChange={(event) =>
              setCustomValue(applyMask(event.target, maskDigits))
            }
            maxLength={PERCENT_DIGITS}
            inputMode="numeric"
            autoComplete="off"
            aria-label={t("Custom alert threshold, in percent")}
            aria-invalid={error ? true : undefined}
            aria-describedby={noteId}
            placeholder="85"
            className="text-text min-w-0 flex-1 bg-transparent text-sm tabular-nums outline-none"
          />
          <span className="text-muted text-[13px]">%</span>
        </div>
      ) : null}

      <p
        id={noteId}
        className={cx("text-meta mt-1.5", error ? "text-expense" : "text-muted")}
      >
        {error ?? alertNote(t, threshold, limitText, currency, carriedOver)}
      </p>
    </fieldset>
  );
}

/**
 * What the chosen percentage actually costs, in the currency the limit is in.
 * Nobody thinks "85%" — they think about when they will be told, and the limit
 * is already on screen to say it with.
 *
 * A carry is part of that price. The backend measures the threshold against the
 * limit *plus* what rolled over, so a note quoting the limit alone would name a
 * figure the alert will not fire on — and it would be wrong only in the cycles
 * where rollover is doing something, which is the worst time to be wrong.
 */
function alertNote(t: Translate, 
  threshold: string,
  limitText: string,
  currency: CurrencyCode,
  carriedOver: number,
): string {
  const ratio = parsePercent(threshold);
  const limit = parseFigure(limitText, currency);

  if (ratio === null) {
    return t("A whole percentage between 1 and 100.");
  }
  if (limit === null || limit <= 0) {
    return t("Alerts once {ratio} of the limit is spent.", { ratio: formatPercent(ratio) });
  }

  const spendable = limit + carriedOver;
  const note = t("Alerts at {spendable} of {spendable2}.", { spendable: formatMoney(Math.round(spendable * ratio), currency), spendable2: formatMoney(spendable, currency) });
  return carriedOver > 0
    ? t("{note} {carriedOver} rolled over into this cycle.", { note, carriedOver: formatMoney(carriedOver, currency) })
    : note;
}
