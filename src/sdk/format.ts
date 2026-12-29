const BYTE_UNITS = ["B", "KB", "MB", "GB", "TB"] as const;

/** 1536 → "1.5 KB". Uses binary units (1024), like Activity Monitor and Finder's memory views. */
export function formatBytes(bytes: number, digits = 1): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(unit === 0 ? 0 : digits)} ${BYTE_UNITS[unit]}`;
}

/** 93784 → "1d 2h 3m". Shows at most the two largest non-zero units. */
export function formatDuration(seconds: number): string {
  const parts: [number, string][] = [
    [Math.floor(seconds / 86_400), "d"],
    [Math.floor((seconds % 86_400) / 3_600), "h"],
    [Math.floor((seconds % 3_600) / 60), "m"],
  ];
  const nonZero = parts.filter(([n]) => n > 0).slice(0, 2);
  return nonZero.length ? nonZero.map(([n, u]) => `${n}${u}`).join(" ") : "<1m";
}

export function formatPercent(fraction: number, digits = 0): string {
  return `${(fraction * 100).toFixed(digits)}%`;
}

/** A change, signed: 0.0123 → "+1.23%"; from 100% on without decimals (long periods): 4.12 → "+412%". */
export function formatChange(fraction: number): string {
  const digits = Math.abs(fraction) >= 1 ? 0 : 2;
  const value = (fraction * 100).toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return `${fraction > 0 ? "+" : ""}${value}%`;
}

/**
 * A day from an API ("2026-11-03") as a date to format. Read as noon local time: "2026-11-03" alone means midnight
 * UTC, which is still the day before in the Americas.
 */
export const localDay = (date: string) => new Date(`${date}T12:00`);

/** Milliseconds ago → "now", "12 min", "3 h", "2 d" (short, for list rows). */
export function formatAge(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h`;
  return `${Math.floor(minutes / (24 * 60))} d`;
}

/** By time zone ("" is this computer's): making a formatter is slow, using one isn't. */
const timeFormats = new Map<string, Intl.DateTimeFormat>();

/** A time as "21:15", always 24-hour (a US browser would say "09:15 PM"), in this computer's time zone or another. */
export function formatTime(time: number | Date, timeZone?: string): string {
  let format = timeFormats.get(timeZone ?? "");
  if (!format) {
    format = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone });
    timeFormats.set(timeZone ?? "", format);
  }
  return format.format(time);
}
