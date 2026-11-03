// Values remembered in this browser, as JSON in localStorage: widgets' view choices (`useStoredState`) and the
// page's own (the last theme). Storage can be unavailable (private windows, blocked site data): reads then give
// undefined and writes are skipped, so nothing that uses it may depend on it.

export function readStored(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? undefined : JSON.parse(raw);
  } catch {
    return undefined;
  }
}

export function store(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Not remembered: see above.
  }
}
