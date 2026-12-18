"use client";

import { useState } from "react";

import { Icon } from "@/components/ui/icon";
import { downloadFile } from "@/lib/download";
import { buildHref, type RawSearchParams } from "@/lib/search-params";
import { useT } from "@/lib/i18n/client";

/** One button per file the backend can write, over whatever filters it is handed. */

const EXPORT_PATH = "/transactions/export";

const FORMATS = [
  { value: "csv", label: "CSV" },
  { value: "xlsx", label: "Excel" },
  { value: "pdf", label: "PDF" },
] as const;

export function ExportButtons({
  params,
  onDone,
}: {
  readonly params: RawSearchParams;
  readonly onDone?: () => void;
}) {
  const t = useT();
  const [preparing, setPreparing] = useState("");
  const [failure, setFailure] = useState("");

  async function download(format: string) {
    setFailure("");
    setPreparing(format);
    const href = buildHref(EXPORT_PATH, params, {
      format,
      page: undefined,
      size: undefined,
    });
    const error = await downloadFile(t, href, `transactions.${format}`);
    setPreparing("");
    if (error) {
      setFailure(error);
      return;
    }
    onDone?.();
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap gap-2">
        {FORMATS.map((format) => (
          <button
            key={format.value}
            type="button"
            disabled={preparing !== ""}
            className="btn btn-secondary"
            onClick={() => download(format.value)}
          >
            <Icon name="download" size={15} />
            {preparing === format.value ? t("Preparing…") : format.label}
          </button>
        ))}
      </div>
      {failure ? (
        <p role="alert" className="text-expense text-meta">
          {failure}
        </p>
      ) : null}
    </div>
  );
}
