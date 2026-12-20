import type { CSSProperties } from "react";

import type { PAGE_META } from "@/lib/nav";
import type { RampStep } from "@/types/ledger";

/**
 * The colour each screen is lit in — a step of the chart ramp, so both themes
 * already know it. It says where you are; it never says what a figure means.
 */
export type PageKey = keyof typeof PAGE_META;

const HUE_BY_PAGE: Readonly<Record<PageKey, RampStep>> = {
  dashboard: "c5",
  transactions: "c3",
  transactionsImport: "c3",
  budgets: "c7",
  wallets: "c4",
  categories: "c6",
  goals: "c1",
  debts: "c2",
  recurring: "c6",
  insights: "c3",
  shared: "c1",
  reminders: "c7",
  settings: "c5",
  users: "c4",
  roles: "c6",
  roleNew: "c6",
  roleEdit: "c6",
  audit: "c2",
};

const DEFAULT_HUE: RampStep = "c5";

const HUE_BY_SEGMENT: ReadonlyMap<string, RampStep> = new Map(
  Object.entries(HUE_BY_PAGE),
);

/** The channels ride along for `scripts/postcss-legacy-alpha.cjs`, which cannot see a `style`. */
export function hueStyle(hue: RampStep): CSSProperties {
  return {
    "--hue": `var(--color-${hue})`,
    "--hue-rgb": `var(--ll-${hue}-rgb)`,
  } as CSSProperties;
}

export function pageHue(page: PageKey): CSSProperties {
  return hueStyle(HUE_BY_PAGE[page]);
}

/** The same, for a link that only knows its path: `/budgets` → budgets. */
export function pathHue(href: string): CSSProperties {
  const segment = href.split("/")[1] ?? "";
  return hueStyle(HUE_BY_SEGMENT.get(segment) ?? DEFAULT_HUE);
}
