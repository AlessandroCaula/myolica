import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { InstanceContext, storedStateKey } from "./context";
import { observeSize, type BoxSize } from "./resize";
import { readStored, store } from "./storage";

export type { BoxSize } from "./resize";

/**
 * The current time, re-rendering every `stepMs`, aligned to the step boundary in local time
 * (e.g. 60_000 re-renders exactly when the minute changes, 3_600_000 on the hour).
 * Prefer the largest step that still looks right — every tick is a re-render.
 * Read fresh on every render, so it's right even just after the step changed or another update re-rendered.
 */
export function useNow(stepMs: number): Date {
  const [, tick] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      // Local time, so hour steps land on the hour in zones like UTC+5:30. Recomputed each tick,
      // so a daylight-saving change only shifts one tick.
      const local = Date.now() - new Date().getTimezoneOffset() * 60_000;
      timer = setTimeout(
        () => {
          tick((n) => n + 1);
          schedule();
        },
        stepMs - (local % stepMs),
      );
    };
    schedule();
    return () => clearTimeout(timer);
  }, [stepMs]);
  return new Date();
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
 * Which of `count` configured things (locations, charts) is shown: remembered in this browser like
 * `useStoredState`, and wrapped around when the list got shorter since. Pair it with `<NextButton>`.
 */
export function useChoice(key: string, count: number): [number, (index: number) => void] {
  const [selected, select] = useStoredState(key, 0);
  return [count > 0 ? selected % count : 0, select];
}

/**
 * Like `useState`, but remembered in this browser for this widget instance (survives reloads).
 * For view choices such as "which location is shown" — not for data that must sync across devices.
 */
export function useStoredState<T>(key: string, initial: T): [T, (value: T) => void] {
  const storageKey = storedStateKey(useContext(InstanceContext), key);
  // Without storage (private windows), the choice lasts until the page reloads.
  const [value, setValue] = useState<T>(() => {
    const saved = readStored(storageKey);
    return saved === undefined ? initial : (saved as T);
  });
  const remember = useCallback(
    (next: T) => {
      setValue(next);
      store(storageKey, next);
    },
    [storageKey],
  );
  return [value, remember];
}
