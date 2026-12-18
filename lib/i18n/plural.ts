import type { Translate } from "@/lib/i18n/translate";

/**
 * "1 budget" / "3 budgets". Both nouns are looked up whole, so a language
 * without plurals simply says the same word twice.
 */
export function plural(
  t: Translate,
  count: number,
  one: string,
  many = `${one}s`,
): string {
  return `${count} ${t(count === 1 ? one : many)}`;
}
