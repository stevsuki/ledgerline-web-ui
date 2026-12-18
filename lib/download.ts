import type { Translate } from "@/lib/i18n/translate";

/** Fetching a file from a click, so a refusal is a sentence and not a broken tab. */

const GENERIC_FAILURE = "The export could not be produced.";
const NOT_STARTED = "The export could not be started.";

/** The filename the server chose, out of `Content-Disposition`. */
function filenameFrom(response: Response, fallback: string): string {
  const disposition = response.headers.get("content-disposition") ?? "";
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  return match?.[1]?.trim() || fallback;
}

/** Hands the browser a file it already has in hand. */
function save(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/** Client only. "" means the file is on its way; anything else says why not. */
export async function downloadFile(t: Translate, 
  href: string,
  fallbackFilename: string,
): Promise<string> {
  try {
    const response = await fetch(href);
    if (!response.ok) {
      return (await response.text()).trim() || t(GENERIC_FAILURE);
    }
    save(await response.blob(), filenameFrom(response, fallbackFilename));
    return "";
  } catch {
    return t(NOT_STARTED);
  }
}
