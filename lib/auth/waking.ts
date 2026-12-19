import { NextResponse, type NextRequest } from "next/server";

import { LANGUAGE_COOKIE, parseLanguage, type Language } from "@/lib/i18n/translate";
import type { ApiFailure } from "@/types/api";

/**
 * What to answer while the API cannot be asked about a session — a free host puts
 * it to sleep, and it takes about a minute to come back.
 */

const RETRY_SECONDS = 5;
const SERVICE_UNAVAILABLE = 503;

/** 4xx answers that are about timing, not about the token. */
const TRANSIENT_STATUSES: readonly number[] = [408, 429];

const COPY: Readonly<Record<Language, { title: string; body: string }>> = {
  en: {
    title: "Waking the server up",
    body: "This can take about a minute. The page reloads by itself, and you stay signed in.",
  },
  id: {
    title: "Server sedang dibangunkan",
    body: "Ini bisa memakan waktu sekitar satu menit. Halaman memuat ulang sendiri, dan Anda tetap masuk.",
  },
};

/** The API looked at the token and refused it, rather than failing to answer. */
export function isSessionRefused(error: ApiFailure): boolean {
  return (
    error.status >= 400 &&
    error.status < 500 &&
    !TRANSIENT_STATUSES.includes(error.status)
  );
}

/** A page that retries on its own and leaves every cookie alone. */
export function wakingResponse(request: NextRequest): NextResponse {
  const language = parseLanguage(request.cookies.get(LANGUAGE_COOKIE)?.value);
  const { title, body } = COPY[language];

  return new NextResponse(
    `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta http-equiv="refresh" content="${RETRY_SECONDS}">
<title>${title}</title>
</head>
<body style="font-family: system-ui, sans-serif; text-align: center; padding: 20vh 24px">
<h1>${title}</h1>
<p>${body}</p>
</body>
</html>`,
    {
      status: SERVICE_UNAVAILABLE,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Retry-After": String(RETRY_SECONDS),
      },
    },
  );
}
