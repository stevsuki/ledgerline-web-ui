import { isRecord, readString } from "@/lib/api/parse";

/** Passing a file the backend wrote on to the browser, or saying why there is none. */

type FileFallback = {
  /** "audit", "transactions" — named in the sentence a failure prints. */
  readonly service: string;
  readonly contentType: string;
  readonly filename: string;
};

/** A 4xx names what to change; anything past that is the server's own trouble. */
const SERVER_ERROR = 500;

async function refusalOf(upstream: Response): Promise<string> {
  if (upstream.status >= SERVER_ERROR) {
    return "";
  }
  try {
    const body: unknown = await upstream.json();
    return isRecord(body) ? (readString(body, "message") ?? "") : "";
  } catch {
    return "";
  }
}

/** The raw upstream response as the route handler's own. */
export async function toFileResponse(
  upstream: Response | null,
  fallback: FileFallback,
): Promise<Response> {
  const { service } = fallback;

  if (!upstream) {
    console.error(`${service} export: the API could not be reached`);
    return new Response(`Cannot reach the ${service} service.`, { status: 502 });
  }

  if (!upstream.ok) {
    // Logged with its status: the sentence the caller sees cannot carry that much.
    console.error(`${service} export: the API answered ${upstream.status}`);
    const refusal = await refusalOf(upstream);
    return new Response(
      refusal ||
        `The ${service} service could not produce the export (${upstream.status}).`,
      { status: upstream.status },
    );
  }

  return new Response(upstream.body, {
    headers: {
      "Content-Type": upstream.headers.get("content-type") ?? fallback.contentType,
      "Content-Disposition":
        upstream.headers.get("content-disposition") ??
        `attachment; filename="${fallback.filename}"`,
      // An export is per-person and per-moment; nothing may hold onto it.
      "Cache-Control": "no-store",
    },
  });
}
