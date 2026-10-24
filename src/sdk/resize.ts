// One ResizeObserver shared by the whole page (panels and any widget part measured with
// useElementSize). It only fires when an element actually changes size, so it costs nothing while idle.

export interface BoxSize {
  width: number;
  height: number;
}

type OnResize = (size: BoxSize) => void;

const handlers = new WeakMap<Element, OnResize>();
let observer: ResizeObserver | undefined;

/** Calls `onResize` with the element's content-box size (rounded px) now and on every change. Returns a stop function. */
export function observeSize(element: Element, onResize: OnResize): () => void {
  observer ??= new ResizeObserver((entries) => {
    for (const entry of entries) {
      const box = entry.contentBoxSize[0];
      if (box) handlers.get(entry.target)?.({ width: Math.round(box.inlineSize), height: Math.round(box.blockSize) });
    }
  });
  handlers.set(element, onResize);
  observer.observe(element);
  return () => {
    observer?.unobserve(element);
    handlers.delete(element);
  };
}
