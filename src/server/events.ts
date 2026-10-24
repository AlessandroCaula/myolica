// Server-Sent Events hub: one long-lived HTTP response per open dashboard.

const HEARTBEAT_MS = 20_000;
const encoder = new TextEncoder();
const PING = encoder.encode(": ping\n\n");

type Client = ReadableStreamDefaultController<Uint8Array>;

export class EventHub {
  private clients = new Set<Client>();
  private heartbeat: ReturnType<typeof setInterval> | undefined;

  /** @param onClientCountChange called with the new count whenever a client connects or leaves. */
  constructor(private readonly onClientCountChange: (count: number) => void) {}

  /** Create the streaming response. `greet` sends the initial state to just this client. */
  connect(request: Request, greet: (send: (event: string, data: unknown) => void) => void): Response {
    let client: Client;
    const stream = new ReadableStream<Uint8Array>({
      start: (controller) => {
        client = controller;
        this.clients.add(client);
        greet((event, data) => controller.enqueue(encode(event, data)));
        this.changed();
      },
      cancel: () => this.remove(client),
    });
    request.signal.addEventListener("abort", () => this.remove(client));

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  }

  broadcast(event: string, data: unknown) {
    if (this.clients.size > 0) this.sendAll(encode(event, data));
  }

  /** Ends every stream (browsers reconnect by themselves) and stops the heartbeat. */
  close() {
    for (const client of this.clients) {
      try {
        client.close();
      } catch {
        // Already closed by the browser.
      }
    }
    this.clients.clear();
    clearInterval(this.heartbeat);
    this.heartbeat = undefined;
  }

  private sendAll(chunk: Uint8Array) {
    for (const client of this.clients) {
      try {
        client.enqueue(chunk);
      } catch {
        this.remove(client);
      }
    }
  }

  private remove(client: Client) {
    if (this.clients.delete(client)) this.changed();
  }

  private changed() {
    const count = this.clients.size;
    if (count > 0 && !this.heartbeat) {
      // Keeps proxies/browsers from closing an idle connection.
      this.heartbeat = setInterval(() => this.sendAll(PING), HEARTBEAT_MS);
    } else if (count === 0) {
      clearInterval(this.heartbeat);
      this.heartbeat = undefined;
    }
    this.onClientCountChange(count);
  }
}

function encode(event: string, data: unknown): Uint8Array {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}
