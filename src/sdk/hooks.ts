import { useEffect, useState } from "react";

/**
 * Current time, re-rendering every `stepMs`, aligned to the step boundary
 * (e.g. 60_000 re-renders exactly when the minute changes).
 * Prefer the largest step that still looks right — every tick is a re-render.
 */
export function useNow(stepMs: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(
        () => {
          setNow(new Date());
          schedule();
        },
        stepMs - (Date.now() % stepMs),
      );
    };
    schedule();
    return () => clearTimeout(timer);
  }, [stepMs]);
  return now;
}
