import { readFile, statfs } from "node:fs/promises";
import os from "node:os";
import { defineServer, run, type DataOf, type ServerContext } from "@myolica/sdk/server";
import { readHardware, type Hardware } from "./hardware";

const DAY = 24 * 3_600_000;

interface State {
  hardware?: Hardware;
  /** When `hardware` was read: it's re-read once a day (battery health changes slowly). */
  readAt: number;
}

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

const DISK_STEP = 2 ** 30 / 10;

async function readDisk() {
  // On macOS "/" is the read-only system volume; user data lives on the Data volume.
  const path = process.platform === "darwin" ? "/System/Volumes/Data" : process.platform === "win32" ? "C:\\" : "/";
  const fs = await statfs(path);
  const total = fs.blocks * fs.bsize;
  // Rounded to 0.1 GB: the exact byte count changes on every write and would re-send the data each time.
  const used = Math.round((total - fs.bavail * fs.bsize) / DISK_STEP) * DISK_STEP;
  return { total, used };
}

const server = defineServer({
  interval: "1m",
  // Each update spawns pmset on macOS.
  minInterval: "5s",
  initialState: (): State => ({ readAt: 0 }),

  async fetch({ state, signal }: ServerContext<{}, State>) {
    if (!state.hardware || Date.now() - state.readAt > DAY) {
      state.hardware = await readHardware(signal);
      state.readAt = Date.now();
    }
    const [battery, disk] = await Promise.all([readBattery(signal), readDisk()]);
    return {
      hostname: os.hostname().replace(/\.local$/, ""),
      hardware: state.hardware,
      // The boot time, not the uptime: it doesn't change, so the data isn't re-sent just because time passed.
      bootTime: Math.round((Date.now() / 1000 - os.uptime()) / 60) * 60_000,
      battery,
      disk,
    };
  },

  // An invented Mac: the real one would show this computer's name and hardware in the README's pictures.
  demo: ({ now }) => ({
    hostname: "My Mac",
    hardware: {
      osVersion: "macOS 15.5",
      model: "MacBook Pro (14-inch)",
      chip: "Apple M4",
      cpuCores: 10,
      coreKinds: "4 Performance + 6 Efficiency",
      gpuCores: 10,
      memory: 16 * 2 ** 30,
      batteryHealth: { cycles: 112, maxCapacity: "96%", condition: "Normal" },
    },
    bootTime: Math.round((now - 3 * DAY - 4 * 3_600_000) / 60_000) * 60_000,
    battery: { level: 0.8, charging: false, pluggedIn: true },
    disk: { total: 1000 * 10 ** 9, used: 412 * 10 ** 9 },
  }),
});

export default server;
export type SystemData = DataOf<typeof server>;
