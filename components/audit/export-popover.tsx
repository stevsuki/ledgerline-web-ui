"use client";

import { useEffect, useId, useRef, useState } from "react";

import { Calendar } from "@/components/ui/calendar";
import { Icon } from "@/components/ui/icon";
import { formatRangeLabel, type DateRange } from "@/lib/dates";
import { downloadFile } from "@/lib/download";
import { buildHref, type RawSearchParams } from "@/lib/search-params";
import { useT } from "@/lib/i18n/client";

/** The audit screen's export control: pick the period, download the file. */

const EXPORT_PATH = "/audit/export";
const RANGE_FALLBACK = "All dates";
const FALLBACK_FILENAME = "audit-log.csv";

type AuditExportPopoverProps = {
  readonly params: RawSearchParams;
  /** The table's range, read once as this popover's opening value. */
  readonly from: string;
  readonly to: string;
  readonly todayIso: string;
  readonly min: string;
  readonly max: string;
  /** The active filters in words, built on the server that applied them. */
  readonly scopeSummary: string;
  /** From `/audit-logs/overview`; 0 when that call did not answer. */
  readonly retentionDays: number;
};

export function AuditExportPopover({
  params,
  from,
  to,
  todayIso,
  min,
  max,
  scopeSummary,
  retentionDays,
}: AuditExportPopoverProps) {
  const t = useT();
  const [isOpen, setOpen] = useState(false);
  const [range, setRange] = useState<DateRange>({ from, to });
  const [isDownloading, setDownloading] = useState(false);
  const [failure, setFailure] = useState("");

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const headingId = useId();

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    function handlePointerDown(event: MouseEvent) {
      if (
        event.target instanceof Node &&
        !containerRef.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  async function download() {
    setFailure("");
    setDownloading(true);

    const error = await downloadFile(t, exportHref, FALLBACK_FILENAME);
    setDownloading(false);
    if (error) {
      setFailure(error);
      return;
    }
    setOpen(false);
  }

  /** The export's own dates win over whatever the URL carries. */
  const exportHref = buildHref(EXPORT_PATH, params, {
    from: range.from || undefined,
    to: range.to || undefined,
    page: undefined,
    size: undefined,
  });

  return (
    <div ref={containerRef} className="flex-none sm:relative">
      <button
        ref={triggerRef}
        type="button"
        className="btn btn-primary h-[38px]"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setOpen((previous) => !previous)}
      >
        <Icon name="download" size={15} />{t("Export log")}</button>

      {isOpen ? (
        <div
          id={panelId}
          role="dialog"
          aria-labelledby={headingId}
          className="overlay-surface animate-rise absolute inset-x-4 z-60 mt-2 p-4 sm:inset-x-auto sm:top-11 sm:right-0 sm:mt-0 sm:w-80"
        >
          <h2
            id={headingId}
            className="text-row font-[family-name:var(--font-heading)] font-semibold"
          >{t("Export audit log")}</h2>
          <p className="text-meta text-muted mt-0.5">{t("Choose the period to download. The table stays as it is.")}</p>

          <div className="mt-3.5">
            <Calendar
              value={range}
              onChange={setRange}
              todayIso={todayIso}
              min={min}
              max={max}
              labelledBy={headingId}
            />
          </div>

          <dl className="inset mt-3.5 grid gap-1 p-3">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-meta text-muted">{t("Period")}</dt>
              <dd className="text-note truncate">
                {formatRangeLabel(t, range, t(RANGE_FALLBACK))}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-meta text-muted">{t("Filters")}</dt>
              <dd className="text-note truncate">{scopeSummary}</dd>
            </div>
          </dl>

          {/* Retention is the backend's to report. */}
          {retentionDays > 0 ? (
            <p className="text-meta text-muted mt-2">{t("Events older than {retentionDays} days are archived and cannot be exported.", { retentionDays })}</p>
          ) : null}

          {failure ? (
            <p
              role="alert"
              className="text-expense text-meta border-expense/35 mt-3.5 rounded-[var(--radius-control)] border px-3 py-2"
            >
              {failure}
            </p>
          ) : null}

          <button
            type="button"
            disabled={isDownloading}
            className="btn btn-primary btn-block mt-3.5"
            onClick={download}
          >
            <Icon name="download" size={15} />
            {isDownloading ? t("Preparing…") : t("Download CSV")}
          </button>
        </div>
      ) : null}
    </div>
  );
}
