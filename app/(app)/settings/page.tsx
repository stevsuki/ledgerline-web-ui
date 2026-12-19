import { cookies } from "next/headers";

import { LedgerExport } from "@/components/settings/ledger-export";
import { PasswordForm } from "@/components/settings/password-form";
import { ProfileForm } from "@/components/settings/profile-form";
import { TwoFactorPanel } from "@/components/settings/two-factor-panel";
import { AppScreen } from "@/components/shell/app-screen";
import { LanguageSegment } from "@/components/shell/language-control";
import { ThemeSegment } from "@/components/shell/theme-controls";
import { ScreenStack, SplitGrid } from "@/components/ui/layout";
import { SectionPanel } from "@/components/ui/panel";
import { Avatar } from "@/components/ui/primitives";
import { canReadMenu } from "@/lib/access/menus";
import { fetchTwoFactorStatus } from "@/lib/api/auth";
import { requireAccessToken, requireProfile } from "@/lib/auth/session";
import { RANGE_FILTER_OPTIONS } from "@/lib/data/transactions";
import { formatSince, isoDayOf, todayInJakarta } from "@/lib/dates";
import { PAGE_META } from "@/lib/nav";
import { THEME_COOKIE, parseTheme } from "@/lib/preferences";
import type { Translate } from "@/lib/i18n/translate";
import { titled } from "@/lib/i18n/metadata";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = titled(PAGE_META.settings.title);

/** The export is the ledger's, so it is offered to whoever may read the ledger. */
const TRANSACTIONS_MENU = "transactions";

/** "Changed 6 days ago"; the first password counts as a change. */
function passwordLine(t: Translate, changedAt: string): string {
  const day = isoDayOf(changedAt);
  return day ? t("Changed {day}", { day: formatSince(t, day, todayInJakarta()) }) : t("Set");
}

export default async function SettingsPage() {
  const t = await getT();
  const { user, menus } = await requireProfile();
  const [store, twoFactor] = await Promise.all([
    cookies(),
    fetchTwoFactorStatus(await requireAccessToken()),
  ]);
  const theme = parseTheme(store.get(THEME_COOKIE)?.value);

  return (
    <AppScreen
      page="settings"
      title={t(PAGE_META.settings.title)}
      subtitle={t(PAGE_META.settings.subtitle)}
    >
      <ScreenStack>
        <SplitGrid minWidth={320} ratio={1}>
          <div className="flex flex-col gap-6">
            <SectionPanel title={t("Profile")} bodyClassName="mt-4">
              <div className="flex items-center gap-3.5">
                <Avatar name={user.fullName} size={48} highlight />
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold">
                    {user.fullName}
                  </p>
                  <p className="text-meta text-muted mt-0.5 truncate">
                    {user.email}
                  </p>
                </div>
              </div>
              <ProfileForm
                fullName={user.fullName}
                baseCurrency={user.baseCurrency}
              />
            </SectionPanel>

            <SectionPanel
              title={t("Preferences")}
              bodyClassName="mt-4 flex flex-col gap-4"
              >
              <ThemeSegment initial={theme} />
              <LanguageSegment />
            </SectionPanel>
          </div>

          <div className="flex flex-col gap-6">
            <SectionPanel
              title={t("Security")}
              bodyClassName="mt-4 flex flex-col gap-3.5"
            >
              <PasswordForm changed={passwordLine(t, user.passwordChangedAt)} />
              {twoFactor.ok ? (
                <TwoFactorPanel status={twoFactor.data} />
              ) : (
                <p className="text-meta text-muted border-divider border-t pt-3.5">{t("Two-factor settings could not be loaded. Reload the page to try again.")}</p>
              )}
            </SectionPanel>

            {canReadMenu(menus, TRANSACTIONS_MENU) ? (
              <SectionPanel
                title={t("Data")}
                description={t("Every transaction in the period, across all wallets.")}
                bodyClassName="mt-3.5"
              >
                <LedgerExport
                  ranges={RANGE_FILTER_OPTIONS.map((range) => ({
                    value: range,
                    label: t(range),
                  }))}
                  initial={RANGE_FILTER_OPTIONS[0]}
                />
              </SectionPanel>
            ) : null}
          </div>
        </SplitGrid>
      </ScreenStack>
    </AppScreen>
  );
}
