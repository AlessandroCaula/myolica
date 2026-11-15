// Saving an input once the user is done with it, not per key press: shared by the settings forms.

import { useEffect, useRef } from "react";

/**
 * Calls `onCommit` with the input on its native "change": a colour picked, or a text field left (or Enter). Not per
 * key press or colour dragged, so the layout file isn't rewritten each time. (preact/compat, like React, turns
 * `onChange` into "input" events, so it can't be used for this.)
 */
export function useCommit(onCommit: (input: HTMLInputElement) => void) {
  const ref = useRef<HTMLInputElement>(null);
  const latest = useRef(onCommit);
  latest.current = onCommit;
  useEffect(() => {
    const input = ref.current;
    if (!input) return;
    const commit = () => latest.current(input);
    input.addEventListener("change", commit);
    return () => input.removeEventListener("change", commit);
  }, []);
  return ref;
}
