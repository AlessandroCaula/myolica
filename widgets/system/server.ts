import { readFile, statfs } from "node:fs/promises";
import os from "node:os";
import { defineServer, run, type DataOf, type ServerContext } from "@myolica/sdk/server";

interface Battery {
  /** 0–1 */
  level: number;
  charging: boolean;
  pluggedIn: boolean;
  /** "h:mm" until empty (on battery) or full (charging), when the OS has an estimate. */
  remaining?: string;
}

async function readBattery(signal: AbortSignal): Promise<Battery | undefined> {
  if (process.platform === "darwin") {
    // e.g. " -InternalBattery-0 (id=…)	75%; discharging; 3:12 remaining present: true"
    // (the estimate reads "(no estimate)" while macOS is still calculating, "0:00" when full)
    const out = await run(["pmset", "-g", "batt"], signal);
    const match = /(\d+)%;\s*([^;]+);/.exec(out);
    if (!match) return undefined; // desktop Mac
    const status = match[2]!.trim();
    const remaining = /(\d+:\d{2}) remaining/.exec(out)?.[1];
    return {
      level: Number(match[1]) / 100,
      charging: status === "charging",
      pluggedIn: out.includes("AC Power"),
      remaining: remaining === "0:00" ? undefined : remaining,
    };
  }
  if (process.platform === "linux") {
    const base = "/sys/class/power_supply/BAT0";
    try {
      const [capacity, status] = await Promise.all([
        readFile(`${base}/capacity`, "utf8"),
        readFile(`${base}/status`, "utf8"),
      ]);
      const s = status.trim();
      return { level: Number(capacity) / 100, charging: s === "Charging", pluggedIn: s !== "Discharging" };
    } catch {
      return undefined;
    }
  }
  return undefined;
}

async function readDisk() {
  // On macOS "/" is the read-only system volume; user data lives on the Data volume.
  const path = process.platform === "darwin" ? "/System/Volumes/Data" : process.platform === "win32" ? "C:\\" : "/";
  const fs = await statfs(path);
  const total = fs.blocks * fs.bsize;
  return { total, used: total - fs.bavail * fs.bsize };
}

async function readOsVersion(signal: AbortSignal): Promise<string> {
  if (process.platform === "darwin") return `macOS ${(await run(["sw_vers", "-productVersion"], signal)).trim()}`;
  return `${os.type()} ${os.release()}`;
}

const server = defineServer({
  interval: "30s",
  initialState: () => ({ osVersion: undefined as string | undefined }),

  async fetch({ state, signal }: ServerContext<{}, { osVersion?: string }>) {
    state.osVersion ??= await readOsVersion(signal);
    const [battery, disk] = await Promise.all([readBattery(signal), readDisk()]);
    return {
      hostname: os.hostname().replace(/\.local$/, ""),
      osVersion: state.osVersion,
      uptime: Math.round(os.uptime()),
      battery,
      disk,
    };
  },
});

export default server;
export type SystemData = DataOf<typeof server>;
