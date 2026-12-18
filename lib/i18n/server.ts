import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";

import {
  LANGUAGE_COOKIE,
  parseLanguage,
  translatorFor,
  type Language,
  type Translate,
} from "@/lib/i18n/translate";

/** The reader's language, off the cookie. One read per request. */
export const getLanguage = cache(async (): Promise<Language> => {
  const store = await cookies();
  return parseLanguage(store.get(LANGUAGE_COOKIE)?.value);
});

/** The translator for server components, data readers and Server Actions. */
export async function getT(): Promise<Translate> {
  return translatorFor(await getLanguage());
}
