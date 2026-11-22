import os from "node:os";
import { type DataOf, defineServer, run, type ServerContext } from "@myolica/sdk/server";

const HISTORY = 60;
/**
 * A byte count rounded to what the widget shows (one decimal in its unit, like `formatBytes`: "12.2 GB", "30.5 MB"):
 * no more precision than is shown. (The history gains a point every run, so the data is sent every run anyway.)
 */
function rounded(bytes: number): number {
  const step = 1024 ** Math.max(0, Math.floor(Math.log(Math.max(bytes, 1)) / Math.log(1024))) / 10;
  return Math.round(bytes / step) * step;
}

interface Memory {
  total: number;
  used: number;
  /** Reclaimable file cache (macOS only). */
  cached?: number;
  swapUsed?: number;
  pressure?: "normal" | "warn" | "critical";
}

/**
 * macOS: `os.freemem()` only counts completely unused pages, so it reports ~99% used.
 * Compute "Memory Used" the way Activity Monitor does: app + wired + compressed.
 */
async function readDarwin(signal: AbortSignal): Promise<Memory> {
  const [vmStat, sysctl] = await Promise.all([
    run(["vm_stat"], signal),
    run(["sysctl", "-n", "vm.swapusage", "kern.memorystatus_vm_pressure_level"], signal),
  ]);

  const pageSize = Number(/page size of (\d+) bytes/.exec(vmStat)?.[1] ?? 16384);
  const pages = (label: string) => Number(new RegExp(`${label}:\\s+(\\d+)`).exec(vmStat)?.[1] ?? 0) * pageSize;
  const purgeable = pages("Pages purgeable");
  const app = pages("Anonymous pages") - purgeable;
  const wired = pages("Pages wired down");
  const compressed = pages("Pages occupied by compressor");

  const [swapLine = "", pressureLine = ""] = sysctl.trim().split("\n");
  const swapUsedMb = Number(/used = ([\d.]+)M/.exec(swapLine)?.[1] ?? 0);
  const pressure = ({ 1: "normal", 2: "warn", 4: "critical" } as const)[Number(pressureLine) as 1 | 2 | 4];

  return {
    total: os.totalmem(),
    used: app + wired + compressed,
    cached: pages("File-backed pages") + purgeable,
    swapUsed: swapUsedMb * 1024 * 1024,
    pressure,
  };
}

/** Linux/Windows: freemem() is "available" memory there, so this is accurate enough. */
function readGeneric(): Memory {
  return { total: os.totalmem(), used: os.totalmem() - os.freemem() };
}

const server = defineServer({
  interval: "5s",
  // On macOS each run spawns vm_stat and sysctl: not more often than this.
  minInterval: "5s",
  initialState: () => ({ history: [] as number[] }),

  async fetch({ state, signal }: ServerContext<{}, { history: number[] }>) {
    const memory = process.platform === "darwin" ? await readDarwin(signal) : readGeneric();
    const fraction = Math.round((memory.used / memory.total) * 1000) / 1000;

    state.history.push(fraction);
    if (state.history.length > HISTORY) state.history.shift();

    const { cached, swapUsed } = memory;
    return {
      ...memory,
      used: rounded(memory.used),
      ...(cached !== undefined && { cached: rounded(cached) }),
      ...(swapUsed !== undefined && { swapUsed: rounded(swapUsed) }),
      fraction,
      history: [...state.history],
    };
  },

  // For the README's pictures: a 16 GB machine about two-thirds full, steady.
  demo: () => {
    const total = 16 * 2 ** 30;
    const history = Array.from(
      { length: HISTORY },
      (_, i) => Math.round((0.66 + 0.01 * Math.sin(i / 6)) * 1000) / 1000,
    );
    const fraction = history.at(-1)!;
    return {
      total,
      used: rounded(fraction * total),
      cached: rounded(2.3 * 2 ** 30),
      swapUsed: rounded(0.4 * 2 ** 30),
      pressure: "normal" as const,
      fraction,
      history,
    };
  },
});

export default server;
export type MemoryData = DataOf<typeof server>;
