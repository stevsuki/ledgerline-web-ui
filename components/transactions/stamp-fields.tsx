"use client";

import { useState } from "react";

import { DateField } from "@/components/ui/date-field";
import { clockTimeOf, isoDayOf } from "@/lib/dates";
import { useT } from "@/lib/i18n/client";

/**
 * When it happened, as a day and a clock time.
 *
 * A new record opens on this very minute rather than on midnight: a wallet's
 * balance counts only what came after it was stated, so an entry stamped 00:00
 * today would never move a wallet stated this morning. `openedAt` carries the
 * seconds the time field cannot show — see `stampOf`.
 */
export function StampFields({
  idPrefix,
  date,
  time,
  occurredAt,
  openedAt,
  error,
}: {
  readonly idPrefix: string;
  /** Blank on a new record. */
  readonly date: string;
  readonly time: string;
  readonly occurredAt: string;
  readonly openedAt: string;
  readonly error?: string;
}) {
  const t = useT();
  const [day, setDay] = useState(date || isoDayOf(openedAt));

  return (
    <div className="grid grid-cols-2 gap-3">
      <DateField
        id={`${idPrefix}-date`}
        name="date"
        label={t("Date")}
        value={day}
        onChange={setDay}
        required
        error={error}
      />
      <div className="field">
        <label htmlFor={`${idPrefix}-time`}>{t("Time")}</label>
        <input
          id={`${idPrefix}-time`}
          name="time"
          className="input"
          type="time"
          defaultValue={time || clockTimeOf(openedAt)}
        />
      </div>
      <input
        type="hidden"
        name="occurred_exact"
        value={occurredAt || openedAt}
        readOnly
      />
    </div>
  );
}
