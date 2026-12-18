"use client";

import { createContext, useContext, type ReactNode } from "react";

import {
  DEFAULT_LANGUAGE,
  translatorFor,
  type Language,
  type PhraseValues,
  type Translate,
} from "@/lib/i18n/translate";

const LanguageContext = createContext<Language>(DEFAULT_LANGUAGE);

/** Wraps the whole document, so the first client render matches the server's. */
export function LanguageProvider({
  language,
  children,
}: {
  readonly language: Language;
  readonly children: ReactNode;
}) {
  return (
    <LanguageContext.Provider value={language}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): Language {
  return useContext(LanguageContext);
}

/** The translator for client components. */
export function useT(): Translate {
  return translatorFor(useLanguage());
}

/**
 * One phrase as text, for a shared primitive drawn inside both server and client
 * trees, where neither `getT` nor `useT` can be called directly.
 */
export function Phrase({
  text,
  values,
}: {
  readonly text: string;
  readonly values?: PhraseValues;
}) {
  return useT()(text, values);
}
