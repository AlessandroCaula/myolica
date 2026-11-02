// The page's own remembered values in this browser (not widgets': those use the SDK's useStoredState).
// Storage can be unavailable (private windows, blocked site data): reads then give null and writes are skipped,
// so nothing that uses it may depend on it.

export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not remembered: see above.
  }
}
