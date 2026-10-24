import { useRef, type PointerEvent, type RefObject } from "react";
import { layoutFor } from "../../sdk/size";
import { isFree, type Rect } from "../../shared/layout";
import type { DashboardConfig, WidgetInstance } from "../../shared/protocol";
import { gridArea } from "../Panel";
import { widgets } from "../registry";
import { cellAt, resize, sameRect, type Cell } from "./geometry";

interface Drag {
  mode: "move" | "resize";
  /** Cell under the pointer when the drag started; movement is measured from here. */
  from: Cell;
  origin: Rect;
}

/**
 * Sits on top of one panel in edit mode: drag it to move the widget, drag the corner to resize.
 * Changes snap to whole cells, and apply only when the new spot is free and still fits one of the
 * widget's layouts (so it can't shrink below its smallest one).
 */
export function EditOverlay(props: {
  instance: WidgetInstance;
  layout: DashboardConfig;
  gridRef: RefObject<HTMLElement | null>;
  onChange: (rect: Rect) => void;
  onSettings: () => void;
  onRemove: () => void;
}) {
  const { instance, layout, gridRef } = props;
  const definition = widgets[instance.type]?.definition;
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);

  const cellUnder = (event: PointerEvent<HTMLElement>) =>
    cellAt(event.clientX, event.clientY, gridRef.current!.getBoundingClientRect(), layout.grid);

  const startDrag = (mode: Drag["mode"]) => (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0 || !gridRef.current) return;
    event.stopPropagation(); // the resize handle sits inside the movable overlay
    event.preventDefault(); // no text selection or native drag while dragging
    // Capture on the overlay, so it keeps receiving the pointer even outside its (moving) box.
    root.current?.setPointerCapture(event.pointerId);
    const { x, y, w, h } = instance;
    drag.current = { mode, from: cellUnder(event), origin: { x, y, w, h } };
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const current = drag.current;
    if (!current) return;
    const cell = cellUnder(event);
    const dx = cell.col - current.from.col;
    const dy = cell.row - current.from.row;
    const next =
      current.mode === "move"
        ? { ...current.origin, x: current.origin.x + dx, y: current.origin.y + dy }
        : resize(current.origin, dx, dy, layout.grid);
    const allowed =
      isFree(next, layout.grid, layout.widgets, instance.id) && (!definition || layoutFor(definition.sizes, next) !== undefined);
    if (allowed && !sameRect(next, instance)) props.onChange(next);
  };

  const endDrag = () => {
    drag.current = null;
  };

  // Buttons inside the overlay must not start a drag.
  const keepClick = (event: PointerEvent<HTMLElement>) => event.stopPropagation();

  return (
    <div
      ref={root}
      className="edit-overlay"
      style={gridArea(instance)}
      onPointerDown={startDrag("move")}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <div className="edit-overlay-bar">
        <span className="edit-overlay-title">
          {definition?.title ?? instance.type}{" "}
          <span className="sdk-faint">
            {instance.w}×{instance.h}
            {definition && ` · ${layoutFor(definition.sizes, instance)}`}
          </span>
        </span>
        <button type="button" className="edit-icon" title="Settings" onPointerDown={keepClick} onClick={props.onSettings}>
          ⚙
        </button>
        <button type="button" className="edit-icon" title="Remove" onPointerDown={keepClick} onClick={props.onRemove}>
          ✕
        </button>
      </div>
      <div className="edit-resize" title="Drag to resize" onPointerDown={startDrag("resize")} />
    </div>
  );
}
