import { type PointerEvent, type RefObject, useRef } from "react";
import { sizeFor } from "../../sdk/size";
import { arrange, type Layout, type PlacedWidget, type Rect } from "../../shared/layout";
import { gridArea } from "../Panel";
import { widgets } from "../registry";
import { type Cell, cellAt, cellPitch, resize, sameRect } from "./geometry";

/** The smallest a frame gets while resizing, so its title bar and corner stay usable. */
const MIN_FRAME_PX = 48;

interface Drag {
  mode: "move" | "resize";
  /** Cell under the pointer when the drag started; movement is measured from here. */
  from: Cell;
  origin: Rect;
  /** The board when the drag started: each step is arranged from it, so pushed widgets can go back. */
  board: readonly PlacedWidget[];
  /** The last target tried, so the board is arranged once per cell, not on every pointer move. */
  last: Rect;
  /** Where the widget will land: the last target that could be arranged. */
  landed: Rect;
  /** Pointer position and frame size at the start, and px per cell, for the frame that follows the pointer. */
  start: { x: number; y: number };
  size: { width: number; height: number };
  pitch: { x: number; y: number };
}

/**
 * Sits on top of one panel in edit mode: drag it to move the widget, drag the corner to resize.
 * While dragging, this frame follows the pointer smoothly (moving: its position, resizing: its corner) and the widget
 * below snaps to where it will land.
 * Changes snap to whole cells. Widgets in the way make room (`arrange`: swap, or the nearest free spot); a change
 * applies only when they can, and when the widget still fits one of its layouts (it can't shrink below its smallest).
 */
export function EditOverlay(props: {
  instance: PlacedWidget;
  layout: Layout;
  gridRef: RefObject<HTMLElement | null>;
  /** Shown raised, as while dragging: a widget just added that follows the pointer. */
  lifted?: boolean;
  onArrange: (widgets: readonly PlacedWidget[]) => void;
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
    const origin = { x, y, w, h };
    const box = root.current?.getBoundingClientRect();
    drag.current = {
      mode,
      from: cellUnder(event),
      origin,
      board: layout.widgets,
      last: origin,
      landed: origin,
      start: { x: event.clientX, y: event.clientY },
      size: { width: box?.width ?? 0, height: box?.height ?? 0 },
      pitch: cellPitch(gridRef.current.getBoundingClientRect(), layout.grid),
    };
    root.current?.classList.add("edit-lifted");
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const current = drag.current;
    if (!current) return;
    follow(current, event);
    const cell = cellUnder(event);
    const dx = cell.col - current.from.col;
    const dy = cell.row - current.from.row;
    const next =
      current.mode === "move"
        ? { ...current.origin, x: current.origin.x + dx, y: current.origin.y + dy }
        : resize(current.origin, dx, dy, layout.grid);
    if (sameRect(next, current.last)) return;
    current.last = next;
    if (definition && sizeFor(definition.sizes, next) === undefined) return;
    const arranged = arrange(current.board, instance.id, next, layout.grid);
    if (!arranged) return;
    current.landed = next;
    follow(current, event);
    props.onArrange(arranged);
  };

  /**
   * Keeps the frame with the pointer, set on the element directly so moving the mouse re-renders nothing.
   * Moving: shifted by the pointer's distance from where it started, minus how far the widget already snapped.
   * Resizing: its top-left stays put, so its size is the starting size plus the pointer's distance.
   */
  const follow = (current: Drag, event: PointerEvent<HTMLElement>) => {
    const style = root.current?.style;
    if (!style) return;
    const dx = event.clientX - current.start.x;
    const dy = event.clientY - current.start.y;
    if (current.mode === "move") {
      const x = dx - (current.landed.x - current.origin.x) * current.pitch.x;
      const y = dy - (current.landed.y - current.origin.y) * current.pitch.y;
      style.setProperty("transform", `translate(${x}px, ${y}px)`);
    } else {
      style.setProperty("width", `${Math.max(MIN_FRAME_PX, current.size.width + dx)}px`);
      style.setProperty("height", `${Math.max(MIN_FRAME_PX, current.size.height + dy)}px`);
    }
  };

  const endDrag = () => {
    drag.current = null;
    for (const name of ["transform", "width", "height"]) root.current?.style.removeProperty(name);
    root.current?.classList.remove("edit-lifted");
  };

  // Buttons inside the overlay must not start a drag.
  const keepClick = (event: PointerEvent<HTMLElement>) => event.stopPropagation();

  return (
    <div
      ref={root}
      className={props.lifted ? "edit-overlay edit-lifted" : "edit-overlay"}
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
            {definition && ` · ${sizeFor(definition.sizes, instance)}`}
          </span>
        </span>
        <button
          type="button"
          className="edit-icon"
          title="Settings"
          onPointerDown={keepClick}
          onClick={props.onSettings}
        >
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
