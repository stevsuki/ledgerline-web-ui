import type { Metadata } from "next";

import { getT } from "@/lib/i18n/server";

/** A page's `generateMetadata`: its title, in the reader's language. */
export function titled(title: string): () => Promise<Metadata> {
  return async () => {
    const t = await getT();
    return { title: t(title) };
  };
}
