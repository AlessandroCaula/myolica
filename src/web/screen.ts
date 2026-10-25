// This screen's grid, and telling the server what this screen shows (so it runs only those widgets).

import { useEffect, useRef, useState } from "react";
import { gridFor } from "../shared/boards";
import type { DashboardConfig, GridConfig } from "../shared/protocol";
import { connect } from "./store";

/** Wait this long after the last resize event, so dragging a window's edge doesn't flip boards mid-drag. */
const SETTLE_MS = 250;

/** `?grid=15x8` shows the board for that grid on any screen (testing, or a screen that should match another). */
const forced = /^(\d+)x(\d+)$/.exec(new URLSearchParams(location.search).get("grid") ?? "");

function forcedGrid(gap: number): GridConfig | undefined {
  return forced ? { columns: Number(forced[1]), rows: Number(forced[2]), gap } : undefined;
}

/** What to tell the server when connecting: the forced grid, or the window size (it works out the grid). */
export const screenQuery = () => (forced ? `grid=${forced[0]}` : `screen=${window.innerWidth}x${window.innerHeight}`);

/** This screen's grid: as many cells of the configured size as fit the window, updated when it's resized. */
export function useScreenGrid(config: Pick<DashboardConfig, "cell" | "gap">): GridConfig {
  const { cell, gap } = config;
  const measure = () => forcedGrid(gap) ?? gridFor(window.innerWidth, window.innerHeight, { cell, gap });
  const [grid, setGrid] = useState(measure);
  const shown = useRef(grid);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      const next = measure();
      const current = shown.current;
      if (current.columns === next.columns && current.rows === next.rows && current.gap === next.gap) return;
      shown.current = next;
      setGrid(next);
      // Another board now: tell the server, so it runs that board's widgets instead.
      connect(screenQuery());
    };
    const onResize = () => {
      clearTimeout(timer);
      timer = setTimeout(update, SETTLE_MS);
    };
    update(); // the cell size or gap may have changed
    window.addEventListener("resize", onResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
  }, [cell.w, cell.h, gap]);

  return grid;
}
