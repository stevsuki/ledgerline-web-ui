import Link from "next/link";
import type { ReactNode } from "react";

import { AppChromeProvider } from "@/components/shell/app-chrome";
import { LanguagePicker } from "@/components/shell/language-control";
import { ScreenAura } from "@/components/shell/screen-aura";
import { hueStyle } from "@/lib/hue";
import { getT } from "@/lib/i18n/server";

/** The auth routes sit outside the app shell — no rail, no header. */
export default async function AuthLayout({
  children,
}: {
  readonly children: ReactNode;
}) {
  const t = await getT();
  return (
    <AppChromeProvider>
      <div className="app-ground flex min-h-dvh flex-col items-center justify-center gap-6 p-4 sm:p-6">
        <ScreenAura style={hueStyle("c6")} isPinned />
        <main className="animate-fade w-full max-w-[400px]">{children}</main>

        <nav className="text-muted flex flex-wrap justify-center gap-4 text-note">
          <Link href="/sign-in" className="hover:text-accent">{t("Sign in")}</Link>
          <Link href="/register" className="hover:text-accent">{t("Create account")}</Link>
          <Link href="/reset-password" className="hover:text-accent">{t("Reset password")}</Link>
        </nav>
        <LanguagePicker />
      </div>
    </AppChromeProvider>
  );
}
