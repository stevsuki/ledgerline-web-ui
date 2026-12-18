"use client";

import { usePopover } from "@/components/shell/use-popover";
import { ExportButtons } from "@/components/transactions/export-buttons";
import { Icon } from "@/components/ui/icon";
import type { RawSearchParams } from "@/lib/search-params";
import { useT } from "@/lib/i18n/client";

/**
 * The transactions bar's export: every row the filters match, in the file picked.
 * On a phone the menu spans the panel it sits in, since the button may wrap anywhere.
 */
export function ExportMenu({
  params,
  scope,
}: {
  readonly params: RawSearchParams;
  /** "41 entries · this month" — what the file will hold. */
  readonly scope: string;
}) {
  const t = useT();
  const { isOpen, toggle, close, containerRef, panelId } = usePopover();

  return (
    <div ref={containerRef} className="flex-none sm:relative">
      <button
        type="button"
        className="btn btn-secondary h-9.5"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={toggle}
      >
        <Icon name="download" size={15} />{t("Export")}</button>

      {isOpen ? (
        <div
          id={panelId}
          className="overlay-surface animate-rise absolute inset-x-4 z-60 mt-2 p-4 sm:inset-x-auto sm:top-11 sm:right-0 sm:mt-0 sm:w-80"
        >
          <h2 className="text-row font-semibold">{t("Export transactions")}</h2>
          <p className="text-meta text-muted mt-0.5 mb-3.5">{t("Every page of the current filters: {scope}.", { scope })}</p>
          <ExportButtons params={params} onDone={close} />
        </div>
      ) : null}
    </div>
  );
}
