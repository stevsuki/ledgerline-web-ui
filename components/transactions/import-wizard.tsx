"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { FormBanner } from "@/components/auth/form-feedback";
import { useAppChrome } from "@/components/shell/app-chrome";
import { ImportColumns } from "@/components/transactions/import-columns";
import { ImportReview } from "@/components/transactions/import-review";
import { Field, SelectField } from "@/components/ui/form";
import { FieldGrid } from "@/components/ui/layout";
import { SectionPanel } from "@/components/ui/panel";
import { toEntries, toReviewRows, totalsOf, type ReviewRow } from "@/lib/import-rows";
import {
  importStatementAction,
  previewStatementAction,
} from "@/lib/imports/actions";
import { readStatementFile } from "@/lib/statement-file";
import type { ImportMapping, ImportPreview } from "@/types/import";
import type { CategoryChoice, WalletChoice } from "@/types/ledger";
import { useT } from "@/lib/i18n/client";

/**
 * Bringing a statement in: pick the file, check the rows, import. Nothing is
 * saved until the last step, and the file itself is never kept.
 */

type Source = {
  readonly walletId: string;
  readonly content: string;
  /** `null` until the columns had to be named by hand. */
  readonly mapping: ImportMapping | null;
  readonly unsignedIsIncome: boolean;
};

const DIRECTIONS = [
  { value: "out", label: "Money out" },
  { value: "in", label: "Money in" },
] as const;

export function ImportWizard({
  wallets,
  categories,
}: {
  /** Never empty: the page sends an account with no wallet to make one. */
  readonly wallets: readonly WalletChoice[];
  readonly categories: readonly CategoryChoice[];
}) {
  const t = useT();
  const router = useRouter();
  const { showToast } = useAppChrome();

  const [source, setSource] = useState<Source>({
    walletId: wallets[0].id,
    content: "",
    mapping: null,
    unsignedIsIncome: false,
  });
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [rows, setRows] = useState<readonly ReviewRow[]>([]);
  const [isNamingColumns, setNamingColumns] = useState(false);
  const [error, setError] = useState("");
  const [isReading, startReading] = useTransition();
  const [isImporting, startImporting] = useTransition();

  function read(next: Source) {
    setSource(next);
    setError("");
    if (next.content === "") {
      return;
    }
    startReading(async () => {
      const answer = await previewStatementAction(next);
      if (!answer.ok) {
        setPreview(null);
        setError(answer.error);
        return;
      }
      setPreview(answer.preview);
      setRows(toReviewRows(answer.preview));
      setNamingColumns(answer.preview.needsMapping);
    });
  }

  async function pickFile(file: File | undefined) {
    if (!file) {
      return;
    }
    const statement = await readStatementFile(t, file);
    if (!statement.ok) {
      setPreview(null);
      setError(statement.error);
      return;
    }
    // Another file may be laid out another way, so the columns start over.
    read({ ...source, content: statement.content, mapping: null });
  }

  function save() {
    setError("");
    startImporting(async () => {
      const answer = await importStatementAction(source.walletId, toEntries(rows));
      if (!answer.ok) {
        setError(answer.error);
        return;
      }
      showToast(
        answer.imported === 1
          ? t("1 transaction imported")
          : t("{imported} transactions imported", { imported: answer.imported }),
      );
      router.push(`/transactions?wallet=${source.walletId}&range=All+time`);
    });
  }

  return (
    <>
      <SectionPanel
        title={t("The statement")}
        description={t("Export it from your bank or e-wallet as CSV. Nothing connects to the bank, and nothing is saved until you press Import.")}
      >
        <FieldGrid minWidth={240}>
          <SelectField
            id="import-wallet"
            label={t("Wallet it belongs to")}
            options={wallets.map((wallet) => ({
              value: wallet.id,
              label: `${wallet.name} · ${wallet.currency}`,
            }))}
            value={source.walletId}
            onChange={(walletId) => read({ ...source, walletId })}
          />
          <Field id="import-file" label={t("CSV file")}>
            <input
              id="import-file"
              type="file"
              accept=".csv,.txt,.tsv,text/csv,text/plain"
              className="input file:text-accent py-2 file:mr-3 file:border-0 file:bg-transparent file:p-0 file:font-semibold"
              onChange={(event) => void pickFile(event.target.files?.[0])}
            />
          </Field>
        </FieldGrid>

        {isReading ? (
          <p role="status" className="text-meta text-muted">{t("Reading the statement…")}</p>
        ) : null}
        {error ? <FormBanner tone="error" message={error} /> : null}

        {preview?.directionUnknown ? (
          <div className="inset flex flex-wrap items-center justify-between gap-3 p-3.5">
            <p className="text-note min-w-0 flex-1">{t("This file never says which way the money ran. Read every row as:")}</p>
            <div className="seg" role="group" aria-label={t("Direction of every row")}>
              {DIRECTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className="seg-opt"
                  disabled={isReading}
                  aria-pressed={source.unsignedIsIncome === (option.value === "in")}
                  onClick={() =>
                    read({ ...source, unsignedIsIncome: option.value === "in" })
                  }
                >
                  {t(option.label)}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {preview && !preview.needsMapping ? (
          <button
            type="button"
            className="btn btn-ghost text-note self-start"
            aria-expanded={isNamingColumns}
            onClick={() => setNamingColumns((open) => !open)}
          >
            {isNamingColumns ? t("Keep the columns as read") : t("Columns read wrong?")}
          </button>
        ) : null}

        {preview && isNamingColumns ? (
          <div className="inset flex flex-col gap-3.5 p-3.5">
            {preview.needsMapping ? (
              <p className="text-note">{t("The columns could not be recognised. Say which one holds what.")}</p>
            ) : null}
            <ImportColumns
              key={JSON.stringify(preview.mapping)}
              columns={preview.columns}
              mapping={preview.mapping}
              isReading={isReading}
              onRead={(mapping) => read({ ...source, mapping })}
            />
          </div>
        ) : null}
      </SectionPanel>

      {preview && !preview.needsMapping ? (
        <ImportReview
          rows={rows}
          totals={totalsOf(rows, preview.balanceStatedAt)}
          currency={preview.currency}
          walletName={preview.walletName}
          skippedLines={preview.skippedLines}
          categories={categories}
          isImporting={isImporting}
          onChange={setRows}
          onImport={save}
        />
      ) : null}
    </>
  );
}
