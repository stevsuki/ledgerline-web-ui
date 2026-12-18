"use client";

import { useState } from "react";

import { SelectField } from "@/components/ui/form";
import { FieldGrid } from "@/components/ui/layout";
import type { ImportColumn, ImportMapping } from "@/types/import";
import type { Translate } from "@/lib/i18n/translate";
import { useT } from "@/lib/i18n/client";

/** Naming the columns of a file nobody has seen the layout of before. */

const NO_COLUMN = -1;

const PARTS: readonly {
  readonly key: keyof ImportMapping;
  readonly label: string;
}[] = [
  { key: "date", label: "Date" },
  { key: "description", label: "Description" },
  { key: "amount", label: "Amount" },
  { key: "direction", label: "In or out (DB/CR)" },
  { key: "debit", label: "Money out" },
  { key: "credit", label: "Money in" },
  { key: "category", label: "Category" },
];

function columnLabel(t: Translate, column: ImportColumn): string {
  const name = column.header || t("Column {index}", { index: column.index + 1 });
  return column.sample ? `${name} — ${column.sample}` : name;
}

function isUsable(mapping: ImportMapping): boolean {
  const hasFigure =
    mapping.amount !== NO_COLUMN ||
    mapping.debit !== NO_COLUMN ||
    mapping.credit !== NO_COLUMN;
  return mapping.date !== NO_COLUMN && hasFigure;
}

export function ImportColumns({
  columns,
  mapping,
  isReading,
  onRead,
}: {
  readonly columns: readonly ImportColumn[];
  readonly mapping: ImportMapping;
  readonly isReading: boolean;
  readonly onRead: (mapping: ImportMapping) => void;
}) {
  const t = useT();
  const [picked, setPicked] = useState(mapping);
  const options = [
    { value: String(NO_COLUMN), label: t("Not in this file") },
    ...columns.map((column) => ({
      value: String(column.index),
      label: columnLabel(t, column),
    })),
  ];

  return (
    <div className="flex flex-col gap-3.5">
      <FieldGrid>
        {PARTS.map((part) => (
          <SelectField
            key={part.key}
            id={`import-column-${part.key}`}
            label={t(part.label)}
            options={options}
            value={String(picked[part.key])}
            onChange={(next) =>
              setPicked((current) => ({ ...current, [part.key]: Number(next) }))
            }
          />
        ))}
      </FieldGrid>
      <p className="text-meta text-muted">{t("A date, and either one amount column or the money out and money in pair.")}</p>
      <button
        type="button"
        className="btn btn-primary self-start"
        disabled={isReading || !isUsable(picked)}
        onClick={() => onRead(picked)}
      >
        {isReading ? t("Reading…") : t("Read with these columns")}
      </button>
    </div>
  );
}
