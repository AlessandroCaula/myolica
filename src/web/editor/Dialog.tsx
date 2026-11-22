import { type ReactNode, useLayoutEffect, useRef } from "react";

/**
 * A modal on the native <dialog> element: the browser provides the backdrop and focus trapping. `onClose` runs
 * however it closes: Esc, ✕, a click outside it, or a `<form method="dialog">` submit. Nothing is lost by closing:
 * the settings form applies each change as it's made.
 */
export function Dialog(props: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => ref.current?.showModal(), []);
  const close = () => ref.current?.close();
  const pressedOutside = useRef(false);

  return (
    <dialog
      ref={ref}
      className={props.className ? `edit-dialog ${props.className}` : "edit-dialog"}
      onClose={props.onClose}
      // The browser's own Esc handling doesn't always close it (a search field in WebKit takes the key first).
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        // Only the dialog closes: the editor's own Esc (leave edit mode) must not see it.
        event.preventDefault();
        event.stopPropagation();
        close();
      }}
      // A click on the backdrop reaches the dialog element itself, at a point outside its box. The press must start
      // there too: selecting text in a field and releasing outside also ends as a click on the dialog.
      onPointerDown={(event) => (pressedOutside.current = outside(event))}
      onClick={(event) => {
        if (pressedOutside.current && outside(event)) close();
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

/** Whether a mouse event on the dialog element is on its backdrop (outside its box), not on its contents. */
function outside(event: {
  target: EventTarget | null;
  currentTarget: HTMLDialogElement;
  clientX: number;
  clientY: number;
}) {
  if (event.target !== event.currentTarget) return false;
  const box = event.currentTarget.getBoundingClientRect();
  return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
}
