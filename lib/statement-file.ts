import type { Translate } from "@/lib/i18n/translate";

/** Reading a statement off the person's own disk. Client only. */

/** The backend's `max=2000000` on the content. */
const MAX_CHARACTERS = 2_000_000;

/** An .xlsx is a zip, and an old .xls an OLE file; neither is text. */
const WORKBOOK_SIGNATURES: readonly (readonly number[])[] = [
  [0x50, 0x4b, 0x03, 0x04],
  [0xd0, 0xcf, 0x11, 0xe0],
];
const UTF16_MARK = [0xff, 0xfe] as const;

export type StatementFile =
  | { readonly ok: true; readonly name: string; readonly content: string }
  | { readonly ok: false; readonly error: string };

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  return signature.every((byte, index) => bytes[index] === byte);
}

/** Older exports are not UTF-8, and say so only by not decoding as it. */
function decode(bytes: Uint8Array): string {
  if (startsWith(bytes, UTF16_MARK)) {
    return new TextDecoder("utf-16le").decode(bytes);
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export async function readStatementFile(t: Translate, file: File): Promise<StatementFile> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (WORKBOOK_SIGNATURES.some((signature) => startsWith(bytes, signature))) {
    return {
      ok: false,
      error: t("That is an Excel workbook. Open it and save it as CSV, then pick that file."),
    };
  }

  const content = decode(bytes);
  if (content.trim() === "") {
    return { ok: false, error: t("That file is empty.") };
  }
  if (content.length > MAX_CHARACTERS) {
    return {
      ok: false,
      error: t("That file is too large. Export a shorter period and bring it in by the month."),
    };
  }
  return { ok: true, name: file.name, content };
}
