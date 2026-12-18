import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { cookies } from "next/headers";

import { IconSprite } from "@/components/ui/icon-sprite";
import { LanguageProvider } from "@/lib/i18n/client";
import { getLanguage, getT } from "@/lib/i18n/server";
import { THEME_COOKIE, parseTheme } from "@/lib/preferences";

import "./globals.css";

/** The artboard's `--font-heading` and `--font-body` are the same family. */
const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: {
      default: "Ledgerline",
      template: "%s · Ledgerline",
    },
    description: t(
      "Every rupiah, in one ledger — budgets, wallets, goals and shared spending for a Jakarta studio.",
    ),
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#121526" },
    { media: "(prefers-color-scheme: light)", color: "#f5f6fb" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Read on the server so the first frame is already in the right theme and language.
  const store = await cookies();
  const theme = parseTheme(store.get(THEME_COOKIE)?.value);
  const language = await getLanguage();

  return (
    <html lang={language} data-theme={theme} className={plusJakarta.variable}>
      <body className="bg-bg text-text min-h-dvh">
        <IconSprite />
        <LanguageProvider language={language}>{children}</LanguageProvider>
      </body>
    </html>
  );
}
