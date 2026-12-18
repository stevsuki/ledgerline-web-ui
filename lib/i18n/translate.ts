import { INDONESIAN } from "@/lib/i18n/messages.id";

/**
 * The app's two languages. English is the source: every phrase is written in the
 * code as it reads in English, and the other language looks it up by that phrase.
 * A phrase with no entry prints in English rather than as a key.
 */

export const LANGUAGES = ["en", "id"] as const;

export type Language = (typeof LANGUAGES)[number];

export const LANGUAGE_COOKIE = "ll-lang";

export const DEFAULT_LANGUAGE: Language = "en";

/** Each language is named in itself, so it can be found from inside the other. */
export const LANGUAGE_NAME: Readonly<Record<Language, string>> = {
  en: "English",
  id: "Bahasa Indonesia",
};

export function parseLanguage(value: string | undefined): Language {
  return LANGUAGES.find((language) => language === value) ?? DEFAULT_LANGUAGE;
}

export type PhraseValues = Readonly<Record<string, string | number>>;

/** `t("Remove {name}", { name })` — the phrase in the reader's language. */
export type Translate = (phrase: string, values?: PhraseValues) => string;

const PLACEHOLDER = /\{(\w+)\}/g;

function fill(phrase: string, values?: PhraseValues): string {
  return values
    ? phrase.replace(PLACEHOLDER, (whole, name: string) =>
        String(values[name] ?? whole),
      )
    : phrase;
}

const TRANSLATE: Readonly<Record<Language, Translate>> = {
  en: fill,
  id: (phrase, values) =>
    fill(
      Object.hasOwn(INDONESIAN, phrase) ? INDONESIAN[phrase] : phrase,
      values,
    ),
};

/** One function per language, so it is stable enough to sit in a dependency list. */
export function translatorFor(language: Language): Translate {
  return TRANSLATE[language];
}

/** A select's options with their labels translated; the values stay what they post. */
export function translateLabels<T extends { readonly label: string }>(
  t: Translate,
  options: readonly T[],
): readonly (Omit<T, "label"> & { readonly label: string })[] {
  return options.map((option) => ({ ...option, label: t(option.label) }));
}
