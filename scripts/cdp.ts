// Headless Chrome, driven over the DevTools protocol: for the screenshot tool and the README's images.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME_PATHS: Partial<Record<NodeJS.Platform, string>> = {
  darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  linux: "google-chrome",
  win32: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
};

// biome-ignore lint/suspicious/noExplicitAny: DevTools answers have a different shape per method; callers read what they asked for
export type Cdp = { send: (method: string, params?: object) => Promise<any> };

/**
 * Starts headless Chrome with a new, empty profile (nothing a previous run stored carries over; `close` deletes it)
 * and connects to its page.
 */
export async function launchChrome(port = 9333): Promise<{ cdp: Cdp; close: () => Promise<void> }> {
  const profile = await mkdtemp(join(tmpdir(), "myolica-chrome-"));
  const close = async () => {
    chrome.kill();
    await chrome.exited;
    await rm(profile, { recursive: true, force: true });
  };
  const chrome = Bun.spawn(
    [
      process.env.CHROME_PATH ?? CHROME_PATHS[process.platform] ?? "google-chrome",
      "--headless=new",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      "--hide-scrollbars",
      "about:blank",
    ],
    { stdout: "ignore", stderr: "ignore" },
  );
  try {
    return { cdp: await connect(port), close };
  } catch (err) {
    await close();
    throw err;
  }
}

async function connect(port: number): Promise<Cdp> {
  let targets: { type: string; webSocketDebuggerUrl: string }[] = [];
  for (let i = 0; i < 50 && !targets.length; i++) {
    try {
      targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    } catch {
      await Bun.sleep(200);
    }
  }
  const page = targets.find((t) => t.type === "page");
  if (!page) throw new Error("could not connect to headless Chrome");

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve) => ws.addEventListener("open", resolve));
  let nextId = 0;
  // biome-ignore lint/suspicious/noExplicitAny: the same untyped DevTools answers as `Cdp.send`
  const pending = new Map<number, (result: any) => void>();
  ws.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data));
    pending.get(message.id)?.(message.result);
  });
  return {
    send: (method, params = {}) =>
      new Promise((resolve) => {
        pending.set(++nextId, resolve);
        ws.send(JSON.stringify({ id: nextId, method, params }));
      }),
  };
}
