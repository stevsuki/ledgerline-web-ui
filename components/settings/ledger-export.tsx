"use client";

import { useState } from "react";

import { ExportButtons } from "@/components/transactions/export-buttons";
import { SelectField } from "@/components/ui/form";
import { useT } from "@/lib/i18n/client";

/** Settings → Data: the whole ledger as a file, over the period picked. */
export function LedgerExport({
  ranges,
  initial,
}: {
  readonly ranges: readonly {
    readonly value: string;
    readonly label: string;
  }[];
  readonly initial: string;
}) {
  const t = useT();
  const [range, setRange] = useState(initial);

  return (
    <div className="flex flex-col gap-3">
      <SelectField
        id="export-range"
        label={t("Period")}
        options={ranges}
        value={range}
        onChange={setRange}
      />
      <ExportButtons params={{ range }} />
    </div>
  );
}
