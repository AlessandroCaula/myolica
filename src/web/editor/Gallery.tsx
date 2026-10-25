import { useState } from "react";
import type { Layout } from "../../shared/layout";
import { widgets } from "../registry";
import { Dialog } from "./Dialog";
import { placementFor } from "./draft";

const entries = Object.entries(widgets).sort(([, a], [, b]) => a.definition.title.localeCompare(b.definition.title));

/** Entries whose title, description, source or type contain every word typed, in any order ("price el" finds Electricity). */
function matching(query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return entries.filter(([type, { definition }]) => {
    const text = `${definition.title} ${definition.description ?? ""} ${definition.source ?? ""} ${type}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

/** Every installed widget (one per folder in widgets/), searchable, with where it would be placed. */
export function Gallery(props: { layout: Layout; onAdd: (type: string) => void; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const shown = matching(query).map(([type, { definition }]) => ({
    type,
    definition,
    fits: placementFor(definition, props.layout) !== undefined,
  }));
  // Enter adds the first widget that matches and fits.
  const first = shown.find((entry) => entry.fits);

  return (
    <Dialog title="Add widget" onClose={props.onClose}>
      <form
        className="edit-search"
        onSubmit={(event) => {
          event.preventDefault();
          if (first) props.onAdd(first.type);
        }}
      >
        <input
          type="search"
          placeholder="Search widgets"
          aria-label="Search widgets"
          autoFocus
          value={query}
          onInput={(event) => setQuery(event.currentTarget.value)}
        />
      </form>
      <ul className="edit-gallery">
        {shown.length === 0 && <li className="sdk-muted">No widget matches "{query}"</li>}
        {shown.map(({ type, definition, fits }) => (
          <li key={type}>
            {/* Title and sizes · what it shows · where the data comes from. */}
            <button type="button" disabled={!fits} onClick={() => props.onAdd(type)}>
              <span className="edit-gallery-title">
                <strong>{definition.title}</strong>
                <span className="sdk-faint">
                  {Object.values(definition.sizes)
                    .map((size) => `${size.w}×${size.h}`)
                    .join(" · ")}
                </span>
              </span>
              <span className="edit-help">{fits ? definition.description : "No free space — make room first"}</span>
              {fits && definition.source && <span className="edit-source">Data: {definition.source}</span>}
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
