"use client";

import { useState, type MouseEvent } from "react";

import { Icon } from "@/components/ui/icon";
import { revealTheme } from "@/lib/motion";
import {
  THEME_COOKIE,
  persistPreference,
  type Theme,
} from "@/lib/preferences";
import { useT } from "@/lib/i18n/client";

/** Theme lives on <html data-theme>, stamped by the server from a cookie. */
function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  persistPreference(THEME_COOKIE, theme);
}

export function ThemeToggle({ initial }: { readonly initial: Theme }) {
  const t = useT();
  const [theme, setTheme] = useState<Theme>(initial);

  function toggle(event: MouseEvent<HTMLButtonElement>) {
    const next: Theme = theme === "dark" ? "light" : "dark";
    revealTheme(event.currentTarget, () => applyTheme(next));
    setTheme(next);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className="btn btn-secondary btn-icon"
      aria-label={theme === "dark" ? t("Switch to light theme") : t("Switch to dark theme")}
    >
      <Icon name={theme === "dark" ? "sun" : "moon"} size={17} />
    </button>
  );
}

const THEME_DESCRIPTION: Readonly<Record<Theme, string>> = {
  dark: "Dark — cool ink ground, one warm accent",
  light: "Light — soft paper ground, one warm accent",
};

/** The Settings screen's Appearance row. */
export function ThemeSegment({ initial }: { readonly initial: Theme }) {
  const t = useT();
  const [theme, setTheme] = useState<Theme>(initial);

  function choose(next: Theme, from: Element) {
    revealTheme(from, () => applyTheme(next));
    setTheme(next);
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-row">{t("Appearance")}</p>
        <p className="text-meta text-muted mt-0.5">
          {t(THEME_DESCRIPTION[theme])}
        </p>
      </div>
      <div className="seg" role="group" aria-label={t("Theme")}>
        <label className="seg-opt">
          <input
            type="radio"
            name="theme"
            value="light"
            checked={theme === "light"}
            onChange={(event) => choose("light", event.currentTarget)}
          />{t("Light")}</label>
        <label className="seg-opt">
          <input
            type="radio"
            name="theme"
            value="dark"
            checked={theme === "dark"}
            onChange={(event) => choose("dark", event.currentTarget)}
          />{t("Dark")}</label>
      </div>
    </div>
  );
}
