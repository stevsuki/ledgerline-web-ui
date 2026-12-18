import { NavDrawer } from "@/components/shell/nav-drawer";
import { NotificationBell } from "@/components/shell/notification-bell";
import { ProfileMenu } from "@/components/shell/profile-menu";
import { RailToggle } from "@/components/shell/rail-toggle";
import { ThemeToggle } from "@/components/shell/theme-controls";
import { OpenTransactionButton } from "@/components/ui/action-button";
import { Icon } from "@/components/ui/icon";
import type { Theme } from "@/lib/preferences";
import type { CurrencyCode, Reminder } from "@/types/ledger";
import { getT } from "@/lib/i18n/server";

/** The sticky bar every screen opens with, and the controls that belong to no screen. */
export async function AppHeader({
  title,
  subtitle,
  fullName,
  baseCurrency,
  theme,
  notifications,
}: {
  readonly title: string;
  readonly subtitle: string;
  readonly fullName: string;
  /** What this account's headline totals are stated in. */
  readonly baseCurrency: CurrencyCode;
  readonly theme: Theme;
  /** What the bell lists: the most urgent reminders, read once per screen. */
  readonly notifications: readonly Reminder[];
}) {
  const t = await getT();
  return (
    <div className="mx-auto flex w-full max-w-[var(--screen-max)] flex-wrap items-center gap-2 sm:gap-3">
      <NavDrawer />
      <RailToggle />

      <div className="min-w-0 flex-[1_1_180px]">
        <h1 className="truncate text-[17px] leading-tight font-semibold tracking-[-0.025em] sm:text-[21px]">
          {title}
        </h1>
        <p className="text-meta text-muted mt-0.5 truncate">{subtitle}</p>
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

      <NotificationBell reminders={notifications} />
      <ThemeToggle initial={theme} />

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
