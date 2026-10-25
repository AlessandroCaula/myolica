import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { InstanceContext, storedStateKey } from "./context";
import { observeSize, type BoxSize } from "./resize";

export type { BoxSize } from "./resize";

/**
 * Current time, re-rendering every `stepMs`, aligned to the step boundary in local time
 * (e.g. 60_000 re-renders exactly when the minute changes, 3_600_000 on the hour).
 * Prefer the largest step that still looks right — every tick is a re-render.
 */
export function useNow(stepMs: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      // Local time, so hour steps land on the hour in zones like UTC+5:30. Recomputed each tick,
      // so a daylight-saving change only shifts one tick.
      const local = Date.now() - new Date().getTimezoneOffset() * 60_000;
      timer = setTimeout(
        () => {
          setNow(new Date());
          schedule();
        },
        stepMs - (local % stepMs),
      );
    };
    schedule();
    return () => clearTimeout(timer);
  }, [stepMs]);
  return now;
}

/**
 * Measure part of a widget: `const [ref, box] = useElementSize<HTMLDivElement>()`, then `<div ref={ref}>`.
 * `box` is undefined until the first measurement (which happens before the first paint).
 * Re-renders only when the size actually changes.
 */
export function useElementSize<T extends Element>(): [RefObject<T | null>, BoxSize | undefined] {
  const ref = useRef<T>(null);
  const [box, setBox] = useState<BoxSize>();
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    let frame = 0;
    const stop = observeSize(element, (next) => {
      // Apply on the next frame: what we render from the size may change the element's own size
      // (e.g. its height), and changing it inside the observer callback makes the browser report
      // "ResizeObserver loop completed with undelivered notifications". One-off, only on resize.
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() =>
        setBox((previous) => (previous?.width === next.width && previous.height === next.height ? previous : next)),
      );
    });
    return () => {
      cancelAnimationFrame(frame);
      stop();
    };
  }, []);
  return [ref, box];
}

/**
 * Like `useState`, but remembered in this browser for this widget instance (survives reloads).
 * For view choices such as "which location is shown" — not for data that must sync across devices.
 */
export function useStoredState<T>(key: string, initial: T): [T, (value: T) => void] {
  const storageKey = storedStateKey(useContext(InstanceContext), key);
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw === null ? initial : (JSON.parse(raw) as T);
    } catch {
      return initial;
    }
  });
  const store = useCallback(
    (next: T) => {
      setValue(next);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Storage can be unavailable (private mode); the choice then lasts until reload.
      }
    },
    [storageKey],
  );
  return [value, store];
}
