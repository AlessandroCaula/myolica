// What the computer is: model, chip, cores, memory and battery health. It (almost) never changes, so the
// server reads it once a day instead of on every update (system_profiler takes ~0.3 s).

import os from "node:os";
import { run } from "@myolica/sdk/server";

export interface Hardware {
  /** "macOS 27.0.1". */
  osVersion: string;
  /** "MacBook Pro (14-inch, M5)"; macOS doesn't know the model year offline. */
  model?: string;
  /** "Apple M5", or the CPU's name elsewhere. */
  chip: string;
  cpuCores: number;
  /** "4 Super + 6 Efficiency" on Apple silicon (the names macOS gives the core kinds). */
  coreKinds?: string;
  gpuCores?: number;
  /** Bytes. */
  memory: number;
  batteryHealth?: { cycles: number; maxCapacity: string; condition: string };
}

/** macOS keeps the marketing name only in the device tree, base64-encoded in ioreg's XML output. */
async function readModel(signal: AbortSignal): Promise<string | undefined> {
  const xml = await run(["ioreg", "-arc", "IOPlatformDevice", "-k", "product-name"], signal);
  const data = /<key>product-name<\/key>\s*<data>([^<]+)<\/data>/.exec(xml)?.[1];
  return data && Buffer.from(data.replace(/\s/g, ""), "base64").toString("utf8").replace(/\0/g, "").trim();
}

/** Performance levels, fastest first: "4 Super + 6 Efficiency". */
async function readCoreKinds(signal: AbortSignal): Promise<string | undefined> {
  const out = await run(["sysctl", "-n", "hw.nperflevels"], signal).catch(() => "");
  const levels = Number(out);
  if (!(levels > 1)) return undefined;
  const keys = Array.from({ length: levels }, (_, i) => [
    `hw.perflevel${i}.physicalcpu`,
    `hw.perflevel${i}.name`,
  ]).flat();
  const values = (await run(["sysctl", "-n", ...keys], signal)).trim().split("\n");
  return Array.from({ length: levels }, (_, i) => `${values[i * 2]} ${values[i * 2 + 1]}`).join(" + ");
}

interface Profile {
  SPDisplaysDataType?: { sppci_cores?: string }[];
  SPPowerDataType?: {
    _name: string;
    sppower_battery_health_info?: {
      sppower_battery_cycle_count?: number;
      sppower_battery_health?: string;
      sppower_battery_health_maximum_capacity?: string;
    };
  }[];
}

/** GPU cores and battery health from one system_profiler call. */
async function readProfile(signal: AbortSignal) {
  const profile = JSON.parse(
    await run(["system_profiler", "-json", "SPDisplaysDataType", "SPPowerDataType"], signal),
  ) as Profile;
  const gpuCores = Number(profile.SPDisplaysDataType?.[0]?.sppci_cores) || undefined;
  const health = profile.SPPowerDataType?.find((p) => p._name === "spbattery_information")?.sppower_battery_health_info;
  const batteryHealth =
    health?.sppower_battery_cycle_count === undefined
      ? undefined
      : {
          cycles: health.sppower_battery_cycle_count,
          // "100 %" with a no-break space → "100%"
          maxCapacity: (health.sppower_battery_health_maximum_capacity ?? "").replace(/\s/g, ""),
          condition: health.sppower_battery_health ?? "",
        };
  return { gpuCores, batteryHealth };
}

export async function readHardware(signal: AbortSignal): Promise<Hardware> {
  const cpus = os.cpus();
  const generic: Hardware = {
    osVersion: `${os.type()} ${os.release()}`,
    chip: cpus[0]?.model.trim() ?? "Unknown CPU",
    cpuCores: cpus.length,
    memory: os.totalmem(),
  };
  if (process.platform !== "darwin") return generic;
  const [osVersion, model, chip, coreKinds, profile] = await Promise.all([
    run(["sw_vers", "-productVersion"], signal).then((out) => `macOS ${out.trim()}`),
    readModel(signal),
    run(["sysctl", "-n", "machdep.cpu.brand_string"], signal).then((out) => out.trim()),
    readCoreKinds(signal),
    readProfile(signal),
  ]);
  return { ...generic, osVersion, model, chip: chip || generic.chip, coreKinds, ...profile };
}
