import os from "node:os";
import { defineServer, run, type DataOf, type ServerContext } from "@myolica/sdk/server";

const HISTORY = 60;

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
  interval: "1m",
  // Each update spawns vm_stat and sysctl on macOS.
  minInterval: "5s",
  initialState: () => ({ history: [] as number[] }),

  async fetch({ state, signal }: ServerContext<{}, { history: number[] }>) {
    const memory = process.platform === "darwin" ? await readDarwin(signal) : readGeneric();
    const fraction = Math.round((memory.used / memory.total) * 1000) / 1000;

    state.history.push(fraction);
    if (state.history.length > HISTORY) state.history.shift();

    return { ...memory, fraction, history: [...state.history] };
  },
});

export default server;
export type MemoryData = DataOf<typeof server>;
