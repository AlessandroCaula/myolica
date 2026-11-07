import { useEffect, useRef } from "react";
import { TIP_ATTRIBUTE } from "../sdk/tooltip";

/** Room between the element and the tooltip, and kept from the window's edges. */
const GAP = 6;

/**
 * The page's one tooltip, for the elements a widget marks with `tip()`. One listener for the whole page that only
 * acts when the pointer enters or leaves such an element, so nothing runs while it moves within one. It sits above
 * the element (below it near the top of the window), outside the panels: their `contain: strict` would clip it.
 */
export function Tooltip() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = ref.current!;
    let shown: Element | null = null;

    const hide = () => {
      shown = null;
      box.hidden = true;
    };
    const show = (target: Element, text: string) => {
      shown = target;
      box.textContent = text;
      box.hidden = false;
      const at = target.getBoundingClientRect();
      const { width, height } = box.getBoundingClientRect();
      const above = at.top - height - GAP;
      box.style.top = `${above >= GAP ? above : at.bottom + GAP}px`;
      box.style.left = `${Math.max(GAP, Math.min(at.left + at.width / 2 - width / 2, innerWidth - width - GAP))}px`;
    };
    const onOver = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target.closest(`[${TIP_ATTRIBUTE}]`) : null;
      if (target === shown) return;
      const text = target?.getAttribute(TIP_ATTRIBUTE);
      if (target && text) show(target, text);
      else hide();
    };
    // Leaving the window.
    const onOut = (event: PointerEvent) => event.relatedTarget === null && hide();

    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerout", onOut);
    // Clicking hides it too: it would cover what the click changes.
    document.addEventListener("pointerdown", hide);
    return () => {
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerout", onOut);
      document.removeEventListener("pointerdown", hide);
    };
  }, []);

  return <div ref={ref} className="tooltip" role="tooltip" hidden />;
}
