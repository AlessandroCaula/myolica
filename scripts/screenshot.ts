// Screenshot the running dashboard and report browser-side cost, via headless Chrome.
// usage: bun run screenshot [out.png] [--width=1920] [--height=1080] [--url=http://127.0.0.1:7777/] [--click=<css selector>]... [--key=ArrowDown]... [--hover=<css selector>]
//
// Prints: JS heap, DOM node count, and main-thread time (script + style + layout)
// spent over 10s of idle — the numbers the performance budget in CONTRIBUTING.md refers to.

import { tmpdir } from "node:os";
import { join } from "node:path";

const args = process.argv.slice(2);
const flag = (name: string, fallback: string) =>
  // Everything after the first "=": a URL can have its own ("?grid=12x6").
  args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const out = args.find((a) => !a.startsWith("--")) ?? join(tmpdir(), "myolica.png");
const width = Number(flag("width", "1920"));
const height = Number(flag("height", "1080"));
const url = flag("url", "http://127.0.0.1:7777/");
/**
 * Before measuring, the `--click`, `--key` and `--hover` steps in the order given — to test interactive UI. A click
 * clicks every element matching the selector; a key is pressed in the focused element (only the keys in KEY_CODES);
 * a hover moves the mouse to the middle of the first matching element.
 */
const steps = args.flatMap((a) => {
  const [, kind, value] = /^--(click|key|hover)=(.*)$/.exec(a) ?? [];
  return kind ? [{ kind, value: value! }] : [];
});
const KEY_CODES: Record<string, number> = { Enter: 13, Escape: 27, ArrowUp: 38, ArrowDown: 40 };
const PORT = 9333;

const CHROME_PATHS: Partial<Record<NodeJS.Platform, string>> = {
  darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  linux: "google-chrome",
  win32: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
};

const chrome = Bun.spawn(
  [
    process.env.CHROME_PATH ?? CHROME_PATHS[process.platform] ?? "google-chrome",
    "--headless=new",
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${join(tmpdir(), "myolica-chrome-profile")}`,
    "--hide-scrollbars",
    "about:blank",
  ],
  { stdout: "ignore", stderr: "ignore" },
);

try {
  const cdp = await connect();
  await cdp.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  await cdp.send("Performance.enable");
  await cdp.send("Page.navigate", { url });
  await Bun.sleep(4_000); // let data arrive
  for (const step of steps) {
    if (step.kind === "key") {
      const code = KEY_CODES[step.value];
      if (code === undefined) throw new Error(`--key: use one of ${Object.keys(KEY_CODES).join(", ")}`);
      for (const type of ["keyDown", "keyUp"]) {
        await cdp.send("Input.dispatchKeyEvent", { type, key: step.value, code: step.value, windowsVirtualKeyCode: code });
      }
      console.log(`pressed        ${step.value}`);
    } else if (step.kind === "hover") {
      const { result } = await cdp.send("Runtime.evaluate", {
        expression: `(() => { const r = document.querySelector(${JSON.stringify(step.value)})?.getBoundingClientRect(); return r && [r.left + r.width / 2, r.top + r.height / 2]; })()`,
        returnByValue: true,
      });
      if (!result.value) throw new Error(`--hover: nothing matches ${step.value}`);
      const [x, y] = result.value as [number, number];
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
      console.log(`hovered        ${step.value}`);
    } else {
      const { result } = await cdp.send("Runtime.evaluate", {
        // Clicked from a timer, like a real click arriving from the event loop: a click run inside this evaluate
        // call can leave it unanswered (seen when opening the Settings dialog from edit mode).
        expression: `(() => { const els = document.querySelectorAll(${JSON.stringify(step.value)}); setTimeout(() => els.forEach((el) => el.click())); return els.length; })()`,
        returnByValue: true,
      });
      console.log(`clicked        ${result.value} element(s) matching ${step.value}`);
    }
    await Bun.sleep(300);
  }

  const before = await metrics(cdp);
  await Bun.sleep(10_000);
  const after = await metrics(cdp);
  const busy = ["ScriptDuration", "RecalcStyleDuration", "LayoutDuration"].reduce(
    (sum, key) => sum + (after[key]! - before[key]!),
    0,
  );

  const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
  await Bun.write(out, Buffer.from(shot.data, "base64"));

  console.log(`screenshot     ${out}`);
  console.log(`JS heap        ${(after.JSHeapUsedSize! / 2 ** 20).toFixed(1)} MB`);
  console.log(`DOM nodes      ${after.Nodes}`);
  console.log(`main thread    ${(busy * 1000).toFixed(1)} ms busy over 10 s idle`);
} finally {
  chrome.kill();
}

async function metrics(cdp: Cdp): Promise<Record<string, number>> {
  const { metrics } = await cdp.send("Performance.getMetrics");
  return Object.fromEntries(metrics.map((m: { name: string; value: number }) => [m.name, m.value]));
}

type Cdp = { send: (method: string, params?: object) => Promise<any> };

async function connect(): Promise<Cdp> {
  let targets: { type: string; webSocketDebuggerUrl: string }[] = [];
  for (let i = 0; i < 50 && !targets.length; i++) {
    try {
      targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
    } catch {
      await Bun.sleep(200);
    }
  }
  const page = targets.find((t) => t.type === "page");
  if (!page) throw new Error("could not connect to headless Chrome");

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve) => ws.addEventListener("open", resolve));
  let nextId = 0;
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
