import type { DashboardConfig } from "../../shared/protocol";
import { widgets } from "../registry";
import { Dialog } from "./Dialog";
import { placementFor } from "./draft";

/** Every installed widget (one per folder in widgets/), with where it would be placed. */
export function Gallery(props: { layout: DashboardConfig; onAdd: (type: string) => void; onClose: () => void }) {
  const entries = Object.entries(widgets).sort(([, a], [, b]) => a.definition.title.localeCompare(b.definition.title));

  return (
    <Dialog title="Add widget" onClose={props.onClose}>
      <ul className="edit-gallery">
        {entries.map(([type, { definition }]) => {
          const fits = placementFor(definition, props.layout) !== undefined;
          return (
            <li key={type}>
              <button type="button" disabled={!fits} onClick={() => props.onAdd(type)}>
                <span>
                  <strong>{definition.title}</strong>{" "}
                  <span className="sdk-faint">
                    {Object.values(definition.sizes)
                      .map((size) => `${size.w}×${size.h}`)
                      .join(" · ")}
                  </span>
                </span>
                <span className="sdk-muted">{fits ? definition.description : "No free space — make room first"}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
