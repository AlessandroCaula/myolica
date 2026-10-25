import { createContext } from "react";

/** The id of the widget instance being rendered. Provided by the host's Panel; used by SDK hooks. */
export const InstanceContext = createContext("");

const STORED_PREFIX = "myolica:";

/** Where `useStoredState` keeps one instance's value in localStorage. */
export const storedStateKey = (instanceId: string, key: string) => `${STORED_PREFIX}${instanceId}:${key}`;

/** Deletes the stored view choices of widget instances that no longer exist (any id not in `keep`). */
export function forgetStoredState(keep: ReadonlySet<string>) {
  try {
    for (const name of Object.keys(localStorage)) {
      if (!name.startsWith(STORED_PREFIX)) continue;
      const id = name.slice(STORED_PREFIX.length, name.indexOf(":", STORED_PREFIX.length));
      if (!keep.has(id)) localStorage.removeItem(name);
    }
  } catch {
    // Storage can be unavailable (private mode): then there's nothing to forget.
  }
}
