// HTTP helpers for widgets' server parts (re-exported by `@myolica/sdk/server`) and the server's image route.

/** The biggest answer we read: real ones are a few hundred KB; a broken or hostile site could send gigabytes. */
const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;
/** An error's explanation is a sentence or two: more isn't read. */
const MAX_ERROR_BYTES = 64 * 1024;

/** For sites that refuse unknown clients (Yahoo, ESPN, image CDNs): looks enough like a browser. */
export const BROWSER_HEADERS = { "User-Agent": "Mozilla/5.0 (Macintosh) Myolica" };

/** An HTTP error, with the status for widgets that react to specific ones (e.g. 429 "Too Many Requests"). */
export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** fetch + status check. */
async function request(url: string | URL, init: RequestInit): Promise<Response> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const host = new URL(url).host;
    // A 5xx is the service's own trouble (down, overloaded, maintenance), and the scheduler retries by itself.
    if (res.status >= 500) throw new HttpError(`${host} is unavailable right now, trying again soon`, res.status);
    // Many APIs explain the error in a JSON "message" (e.g. "Your API token is invalid."): show it, briefly.
    const message = await readBody(res, MAX_ERROR_BYTES).then(
      (body) => (JSON.parse(new TextDecoder().decode(body)) as { message?: unknown }).message,
      () => undefined,
    );
    const detail = typeof message === "string" ? `: ${message.slice(0, 80)}` : "";
    throw new HttpError(`${host} responded ${res.status}${detail}`, res.status);
  }
  return res;
}

/** A response's body, read up to `max` bytes: beyond that it stops downloading and throws. */
export async function readBody(res: Response, max: number): Promise<Uint8Array<ArrayBuffer>> {
  const tooBig = () => new Error(`${new URL(res.url).host} sent more than ${Math.round(max / 1024 / 1024)} MB`);
  if (Number(res.headers.get("content-length")) > max) throw tooBig();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body ?? []) {
    size += chunk.byteLength;
    // Leaving the loop (here by throwing) cancels the download.
    if (size > max) throw tooBig();
    chunks.push(chunk);
  }
  const body = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    body.set(chunk, at);
    at += chunk.byteLength;
  }
  return body;
}

const text = async (res: Response) => new TextDecoder().decode(await readBody(res, MAX_RESPONSE_BYTES));

/**
 * fetch as text (e.g. RSS/XML, CSV). `headers` for APIs that need e.g. a User-Agent or a key. Throws a short
 * `HttpError` on HTTP errors.
 */
export async function fetchText(url: string | URL, signal?: AbortSignal, headers?: HeadersInit): Promise<string> {
  return text(await request(url, { signal, headers }));
}

/** fetch + JSON parse. Throws a short `HttpError` on HTTP errors. */
export async function fetchJson<T>(url: string | URL, signal?: AbortSignal, headers?: HeadersInit): Promise<T> {
  return JSON.parse(await fetchText(url, signal, headers)) as T;
}

/**
 * `fetchJson` for one page of a longer list, with how many there are in all where the service says so in the usual
 * `X-Total-Count` header.
 */
export async function fetchJsonPage<T>(
  url: string | URL,
  signal?: AbortSignal,
  headers?: HeadersInit,
): Promise<{ data: T; total: number | undefined }> {
  const res = await request(url, { signal, headers });
  const total = Number.parseInt(res.headers.get("x-total-count") ?? "", 10);
  return { data: JSON.parse(await text(res)) as T, total: Number.isNaN(total) ? undefined : total };
}

/** POSTs `body` as JSON and parses the JSON answer (e.g. a GraphQL API). Throws a short `HttpError` on HTTP errors. */
export async function postJson<T>(
  url: string | URL,
  body: unknown,
  signal?: AbortSignal,
  headers?: HeadersInit,
): Promise<T> {
  const sent = new Headers(headers);
  sent.set("Content-Type", "application/json");
  return JSON.parse(
    await text(await request(url, { method: "POST", signal, headers: sent, body: JSON.stringify(body) })),
  ) as T;
}
