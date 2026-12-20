import { NavDrawer } from "@/components/shell/nav-drawer";
import { ProfileMenu } from "@/components/shell/profile-menu";
import { RailToggle } from "@/components/shell/rail-toggle";
import { ThemeToggle } from "@/components/shell/theme-controls";
import { OpenScanButton, OpenTransactionButton } from "@/components/ui/action-button";
import { Icon } from "@/components/ui/icon";
import type { ReactNode } from "react";

import type { Theme } from "@/lib/preferences";
import type { CurrencyCode } from "@/types/ledger";
import { getT } from "@/lib/i18n/server";

/** The sticky bar every screen opens with, and the controls that belong to no screen. */
export async function AppHeader({
  title,
  subtitle,
  fullName,
  baseCurrency,
  theme,
  bell,
}: {
  readonly title: string;
  readonly subtitle: string;
  readonly fullName: string;
  /** What this account's headline totals are stated in. */
  readonly baseCurrency: CurrencyCode;
  readonly theme: Theme;
  /** The bell reads its own list, so the bar never waits for it. */
  readonly bell: ReactNode;
}) {
  const t = await getT();
  return (
    <div className="mx-auto flex w-full max-w-[var(--screen-max)] items-center gap-2 sm:gap-3">
      <NavDrawer />
      <RailToggle />

      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[17px] leading-tight font-semibold tracking-[-0.025em] sm:text-[21px]">
          {title}
        </h1>
        {/* Cut to three words it says nothing, so a phone goes without. */}
        <p className="text-meta text-muted mt-0.5 hidden truncate sm:block">{subtitle}</p>
      </div>

      <form
        action="/transactions"
        method="get"
        className="border-divider bg-surface text-muted hidden h-[38px] w-[220px] flex-none items-center gap-[9px] rounded-[var(--radius-control)] border px-3 md:flex"
      >
        <label htmlFor="global-search" className="sr-only">{t("Search transactions")}</label>
        <Icon name="search" size={15} />
        <input
          id="global-search"
          name="q"
          type="search"
          placeholder={t("Search transactions")}
          className="text-text min-w-0 flex-1 bg-transparent text-[13px] outline-none"
        />
      </form>

      <span className="tag tag-neutral hidden h-[38px] flex-none px-3 xl:inline-flex">
        {baseCurrency}
      </span>

      {bell}
      {/* On a phone the theme is changed in Settings; the title needs the room. */}
      <span className="hidden flex-none sm:inline-flex">
        <ThemeToggle initial={theme} />
      </span>

      <OpenScanButton
        label={t("Scan a receipt")}
        className="btn btn-secondary btn-icon min-h-[38px] flex-none lg:w-auto lg:px-[15px]"
      >
        <Icon name="scan" size={15} />
        <span className="hidden lg:inline">{t("Scan a receipt")}</span>
      </OpenScanButton>

      <OpenTransactionButton
        label={t("Add transaction")}
        className="btn btn-primary btn-icon min-h-[38px] flex-none sm:w-auto sm:px-[15px]"
      >
        <Icon name="plus" size={15} />
        <span className="hidden sm:inline">{t("Add transaction")}</span>
      </OpenTransactionButton>

      <ProfileMenu fullName={fullName} />
    </div>
  );
}
