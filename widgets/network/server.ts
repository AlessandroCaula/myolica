import { readFile } from "node:fs/promises";
import os from "node:os";
import { type DataOf, defineServer, run, type ServerContext, seededRandom } from "@myolica/sdk/server";

const HISTORY = 60;

interface Reading {
  iface: string;
  /** Bytes received / sent since boot. */
  rx: number;
  tx: number;
  at: number;
}

interface State {
  previous?: Reading;
  /** Download speed history (B/s), oldest first. */
  down: number[];
  /** Device → port name, e.g. en0 → "Wi-Fi" (macOS, looked up once). */
  ports?: Record<string, string>;
}

/** The interface carrying traffic: the first one with an external IPv4 address, skipping VPN tunnels. */
function primaryInterface(): { name: string; address: string } | undefined {
  for (const [name, addresses] of Object.entries(os.networkInterfaces())) {
    if (/^(utun|ipsec|ppp|tun|wg)/.test(name)) continue;
    const ipv4 = addresses?.find((a) => a.family === "IPv4" && !a.internal);
    if (ipv4) return { name, address: ipv4.address };
  }
  return undefined;
}

/** Byte counters since boot for one interface. */
async function readCounters(iface: string, signal: AbortSignal): Promise<{ rx: number; tx: number }> {
  if (process.platform === "darwin") {
    // The "<Link#…>" row has the 64-bit counters; columns are counted from the end because Address may be empty.
    const out = await run(["netstat", "-ibn", "-I", iface], signal);
    const row = out
      .split("\n")
      .find((line) => line.includes("<Link#"))
      ?.trim()
      .split(/\s+/);
    if (!row || row.length < 7) throw new Error(`No counters for ${iface}`);
    return { rx: Number(row.at(-5)), tx: Number(row.at(-2)) };
  }
  if (process.platform === "linux") {
    const read = (file: string) => readFile(`/sys/class/net/${iface}/statistics/${file}`, "utf8").then(Number);
    const [rx, tx] = await Promise.all([read("rx_bytes"), read("tx_bytes")]);
    return { rx, tx };
  }
  throw new Error("Network speed isn't available on this system");
}

/** "Hardware Port: Wi-Fi\nDevice: en0" pairs → { en0: "Wi-Fi" }. */
async function readPortNames(signal: AbortSignal): Promise<Record<string, string>> {
  if (process.platform !== "darwin") return {};
  const out = await run(["networksetup", "-listallhardwareports"], signal);
  return Object.fromEntries(
    [...out.matchAll(/Hardware Port: (.+)\nDevice: (\S+)/g)].map(([, port, device]) => [device!, port!]),
  );
}

const server = defineServer({
  interval: "5s",
  // On macOS each run spawns netstat: not more often than this.
  minInterval: "5s",
  initialState: (): State => ({ down: [] }),

  async fetch({ state, signal }: ServerContext<{}, State>) {
    const primary = primaryInterface();
    if (!primary) throw new Error("Not connected");
    state.ports ??= await readPortNames(signal);

    const read = async (): Promise<Reading> => ({
      iface: primary.name,
      ...(await readCounters(primary.name, signal)),
      at: Date.now(),
    });
    // Speed is the difference between two readings: on the first run (or after switching network), measure for 1 s.
    if (state.previous?.iface !== primary.name) {
      state.previous = await read();
      await Bun.sleep(1_000);
    }
    const previous = state.previous;
    const current = await read();
    state.previous = current;

    const seconds = (current.at - previous.at) / 1000;
    const rate = (bytes: number) => Math.max(0, Math.round(bytes / seconds));
    const down = rate(current.rx - previous.rx);
    state.down.push(down);
    if (state.down.length > HISTORY) state.down.shift();

    return {
      port: state.ports[primary.name] ?? primary.name,
      address: primary.address,
      down,
      up: rate(current.tx - previous.tx),
      history: [...state.down],
    };
  },

  // For the README's pictures: a quiet connection with a few downloads of different sizes, over the last 5 minutes.
  demo: () => {
    const random = seededRandom(11);
    const downloads = [
      { from: 6, to: 9, rate: 160_000 },
      { from: 21, to: 22, rate: 60_000 },
      { from: 37, to: 43, rate: 95_000 },
      { from: 52, to: 52, rate: 240_000 },
    ];
    const history = Array.from({ length: HISTORY }, (_, i) => {
      const download = downloads.find((d) => i >= d.from && i <= d.to);
      return Math.round(2_000 + 6_000 * random() + (download ? download.rate * (0.7 + 0.3 * random()) : 0));
    });
    return { port: "Wi-Fi", address: "192.168.1.20", down: history.at(-1)!, up: 2_900, history };
  },
});

export default server;
export type NetworkData = DataOf<typeof server>;
