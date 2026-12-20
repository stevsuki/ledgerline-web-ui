import { cookies } from "next/headers";
import { Suspense, ViewTransition, type CSSProperties, type ReactNode } from "react";

import { AppHeader } from "@/components/shell/app-header";
import { NotificationBell } from "@/components/shell/notification-bell";
import { ScreenAura } from "@/components/shell/screen-aura";
import { requireProfile } from "@/lib/auth/session";
import { getNotifications } from "@/lib/data/reminders";
import { pageHue, type PageKey } from "@/lib/hue";
import { THEME_COOKIE, parseTheme } from "@/lib/preferences";
import { getT } from "@/lib/i18n/server";
import type { MenuNode } from "@/types/access";
import type { Reminder } from "@/types/ledger";

/** One line, above everything a preview screen shows. */
async function PreviewBanner() {
  const t = await getT();
  return (
    <p className="border-warn/40 bg-warn/[0.08] text-meta text-muted mx-auto mb-5 flex w-full max-w-[var(--screen-max)] flex-wrap items-center gap-2 rounded-[var(--radius-panel)] border px-3.5 py-2.5">
      <span className="tag tag-neutral flex-none text-[9.5px] tracking-[0.08em] uppercase">{t("Preview")}</span>
      <span>{t("Sample figures from the design, not this workspace. Nothing here is read from your ledger yet.")}</span>
    </p>
  );
}

/** The bell arrives when its list does; the screen does not wait for it. */
async function Bell({ menus }: { readonly menus: readonly MenuNode[] }) {
  return <NotificationBell reminders={await getNotifications(menus)} />;
}

/**
 * One content cap for every screen. The artboard drew three (1200 / 1240 /
 * 1340), which made the header's controls jump sideways on every change of
 * screen; one width keeps the chrome still while the content changes under it.
 */
const SCREEN_MAX = 1280;

const NO_REMINDERS: readonly Reminder[] = [];

/** Every screen opens with this: the gate, and the one width header and content share. */
export async function AppScreen({
  page,
  title,
  subtitle,
  isPreview = false,
  children,
}: {
  /** Which screen this is, and so which hue it is lit in. */
  readonly page: PageKey;
  readonly title: string;
  readonly subtitle: string;
  /**
   * The screen is still drawn from the design fixture rather than the account's
   * own data. It says so at the top rather than only in the rail: a figure is
   * read where it is printed, and every figure below is someone else's.
   */
  readonly isPreview?: boolean;
  readonly children: ReactNode;
}) {
  // The gate, checked next to the render rather than only in the proxy.
  const { user, menus } = await requireProfile();

  const store = await cookies();
  const theme = parseTheme(store.get(THEME_COOKIE)?.value);

  // One width for the screen: the header bar and the content below it both read it.
  const hue = pageHue(page);
  const screenStyle = {
    ...hue,
    "--screen-max": `${SCREEN_MAX}px`,
  } as CSSProperties;

  return (
    <>
      <ScreenAura style={hue} />
      {/* Same nesting as <main> below — gutter on the outer element. */}
      <header
        style={screenStyle}
        className="app-header screen-gutter border-divider bg-bg/70 sticky top-0 z-50 flex-none border-b py-2.5 backdrop-blur-xl backdrop-saturate-150 sm:py-3.5"
      >
        <AppHeader
          title={title}
          subtitle={subtitle}
          fullName={user.fullName}
          baseCurrency={user.baseCurrency}
          theme={theme}
          bell={
            <Suspense fallback={<NotificationBell reminders={NO_REMINDERS} />}>
              <Bell menus={menus} />
            </Suspense>
          }
        />
      </header>

      {/* The column scrolls, not this element, so both edges agree with the header. */}
      {/* Fires when one screen replaces another, never when a filter changes this one. */}
      <ViewTransition enter="screen-in" exit="screen-out" default="none">
        <main
          style={screenStyle}
          className="screen-gutter flex-1 pt-5 pb-16 sm:pt-[30px] sm:pb-20"
        >
          {isPreview ? <PreviewBanner /> : null}
          {children}
        </main>
      </ViewTransition>
    </>
  );
}
