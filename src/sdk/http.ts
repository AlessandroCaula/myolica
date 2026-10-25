// HTTP helpers for widgets' server parts (re-exported by `@myolica/sdk/server`) and the server's image route.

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

/** fetch + status check. `headers` for APIs that need e.g. a User-Agent or a key. */
async function request(url: string | URL, signal?: AbortSignal, headers?: HeadersInit): Promise<Response> {
  const res = await fetch(url, { signal, headers });
  if (!res.ok) {
    // Many APIs explain the error in a JSON "message" (e.g. "Your API token is invalid."): show it, briefly.
    const message = await res.json().then((body: { message?: unknown }) => body.message, () => undefined);
    const detail = typeof message === "string" ? `: ${message.slice(0, 80)}` : "";
    throw new HttpError(`${new URL(url).host} responded ${res.status}${detail}`, res.status);
  }
  return res;
}

/** fetch as text (e.g. RSS/XML, CSV). Throws a short `HttpError` on HTTP errors. */
export async function fetchText(url: string | URL, signal?: AbortSignal, headers?: HeadersInit): Promise<string> {
  return (await request(url, signal, headers)).text();
}

/** fetch + JSON parse. Throws a short `HttpError` on HTTP errors. */
export async function fetchJson<T>(url: string | URL, signal?: AbortSignal, headers?: HeadersInit): Promise<T> {
  return (await (await request(url, signal, headers)).json()) as T;
}
