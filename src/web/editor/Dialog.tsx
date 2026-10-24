import { useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * A modal on the native <dialog> element: the browser provides the backdrop, focus trapping and
 * closing with Esc. `onClose` runs however it closes (Esc, ✕, or a `<form method="dialog">` submit).
 */
export function Dialog(props: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => ref.current?.showModal(), []);

  return (
    <dialog ref={ref} className="edit-dialog" onClose={props.onClose}>
      <header>
        <h2>{props.title}</h2>
        <button type="button" className="edit-icon" aria-label="Close" onClick={() => ref.current?.close()}>
          ✕
        </button>
      </header>
      {props.children}
    </dialog>
  );
}
