"use client";

import { useOptimistic, useTransition } from "react";

import { useAppChrome } from "@/components/shell/app-chrome";
import { Icon } from "@/components/ui/icon";
import type { IconName } from "@/components/ui/icon-sprite";
import { changeDashboardLayoutAction } from "@/lib/dashboard/actions";
import {
  CHART_LABEL,
  LAYOUT_FIELD,
  type ChartKind,
  type WidgetId,
} from "@/lib/dashboard-layout";
import { useT } from "@/lib/i18n/client";

const ICON_BY_KIND: Readonly<Record<ChartKind, IconName>> = {
  area: "chart-area",
  bars: "chart",
  line: "chart-line",
  mirror: "chart-mirror",
  net: "chart-net",
  donut: "chart-donut",
  ranked: "chart-ranked",
  strip: "chart-strip",
  treemap: "grid",
};

const SAVE_FAILED = "That chart could not be saved. Try again.";

/**
 * The form a chart is drawn in, changed at once and saved behind it: the same
 * action the edit bar's buttons post to, without the trip showing.
 */
export function useChartKind<Kind extends ChartKind>(
  widget: WidgetId,
  saved: Kind,
): readonly [Kind, (next: Kind) => void] {
  const t = useT();
  const { showToast } = useAppChrome();
  const [kind, preview] = useOptimistic(saved);
  const [, startTransition] = useTransition();

  function choose(next: Kind) {
    startTransition(async () => {
      preview(next);
      const change = new FormData();
      change.set(LAYOUT_FIELD.widget, widget);
      change.set(LAYOUT_FIELD.chart, next);
      try {
        await changeDashboardLayoutAction(change);
      } catch {
        showToast(t(SAVE_FAILED));
      }
    });
  }

  return [kind, choose];
}

export function ChartKindSwitch<Kind extends ChartKind>({
  kinds,
  kind,
  onChoose,
  label,
}: {
  readonly kinds: readonly Kind[];
  readonly kind: Kind;
  readonly onChoose: (next: Kind) => void;
  readonly label: string;
}) {
  const t = useT();
  return (
    <div className="kind-switch" role="group" aria-label={label}>
      {kinds.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === kind}
          aria-label={t(CHART_LABEL[option])}
          title={t(CHART_LABEL[option])}
          className="kind-opt"
          onClick={() => onChoose(option)}
        >
          <Icon name={ICON_BY_KIND[option]} size={14} />
        </button>
      ))}
    </div>
  );
}
