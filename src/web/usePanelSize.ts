import { useLayoutEffect, useMemo, useState, type RefObject } from "react";
import { observeSize, type BoxSize } from "../sdk/resize";
import { measurePanel, type GridSize, type PanelSize } from "../sdk/size";

/** Measured size of the panel body in `ref`. Undefined until the first measurement (before first paint). */
export function usePanelSize(ref: RefObject<HTMLElement | null>, cells: GridSize): PanelSize | undefined {
  const [px, setPx] = useState<BoxSize>();

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    return observeSize(element, (next) =>
      setPx((previous) => (previous?.width === next.width && previous.height === next.height ? previous : next)),
    );
  }, [ref]);

  const { w, h } = cells;
  return useMemo(() => px && measurePanel(px.width, px.height, { w, h }), [px, w, h]);
}
