import { useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * A modal on the native <dialog> element: the browser provides the backdrop and focus trapping. `onClose` runs
 * however it closes: Esc, ✕, a click outside it, or a `<form method="dialog">` submit. Nothing is lost by closing:
 * the settings form applies each change as it's made.
 */
export function Dialog(props: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => ref.current?.showModal(), []);
  const close = () => ref.current?.close();

  return (
    <dialog
      ref={ref}
      className="edit-dialog"
      onClose={props.onClose}
      // The browser's own Esc handling doesn't always close it (a search field in WebKit takes the key first).
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        // Only the dialog closes: the editor's own Esc (leave edit mode) must not see it.
        event.preventDefault();
        event.stopPropagation();
        close();
      }}
      // A click on the backdrop reaches the dialog element itself, at a point outside its box.
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const box = event.currentTarget.getBoundingClientRect();
        const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
        if (!inside) close();
      }}
    >
      <header>
        <h2>{props.title}</h2>
        <button type="button" className="edit-icon" aria-label="Close" onClick={close}>
          ✕
        </button>
      </header>
      {props.children}
    </dialog>
  );
}
