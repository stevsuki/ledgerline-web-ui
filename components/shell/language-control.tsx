"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";

import { useLanguage, useT } from "@/lib/i18n/client";
import {
  LANGUAGES,
  LANGUAGE_COOKIE,
  LANGUAGE_NAME,
  type Language,
} from "@/lib/i18n/translate";
import { persistPreference } from "@/lib/preferences";

/**
 * The language lives in a cookie the server reads, so a change is written and
 * the screen is asked for again: one source of words, never two on one page.
 */
function useLanguageSwitch() {
  const router = useRouter();
  const [isSwitching, startSwitching] = useTransition();
  const [language, setLanguage] = useOptimistic(useLanguage());

  function choose(next: Language) {
    startSwitching(() => {
      setLanguage(next);
      persistPreference(LANGUAGE_COOKIE, next);
      router.refresh();
    });
  }

  return { language, isSwitching, choose };
}

function LanguageOptions({ className = "seg" }: { readonly className?: string }) {
  const t = useT();
  const { language, isSwitching, choose } = useLanguageSwitch();

  return (
    <div
      className={className}
      role="group"
      aria-label={t("Language")}
      aria-busy={isSwitching}
    >
      {LANGUAGES.map((option) => (
        <button
          key={option}
          type="button"
          lang={option}
          className="seg-opt"
          aria-pressed={option === language}
          onClick={() => choose(option)}
        >
          {LANGUAGE_NAME[option]}
        </button>
      ))}
    </div>
  );
}

/** The Settings screen's Language row. */
export function LanguageSegment() {
  const t = useT();

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-row">{t("Language")}</p>
        <p className="text-meta text-muted mt-0.5">
          {t("Every screen, message and date. Names you typed stay as they are.")}
        </p>
      </div>
      <LanguageOptions />
    </div>
  );
}

/** Under the sign-in card, for somebody who has no settings screen yet. */
export function LanguagePicker() {
  return (
    <LanguageOptions />
  );
}
