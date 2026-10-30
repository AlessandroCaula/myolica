import { useEffect, useRef, useState } from "react";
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

/**
 * Every installed widget (one per folder in widgets/), searchable, with where it would be placed. The arrow keys move
 * through the ones that fit while typing stays in the search box; Enter adds the highlighted one.
 */
export function Gallery(props: { layout: Layout; onAdd: (type: string) => void; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const shown = matching(query).map(([type, { definition }]) => ({
    type,
    definition,
    fits: placementFor(definition, props.layout) !== undefined,
  }));
  const choices = shown.filter((entry) => entry.fits).map((entry) => entry.type);
  const highlighted = choices[Math.min(active, choices.length - 1)];

  // Keep the highlighted entry in view when the arrows move past the visible part of the list.
  useEffect(() => {
    list.current?.querySelector("[data-active]")?.scrollIntoView({ block: "nearest" });
  }, [highlighted]);

  const move = (step: number) => setActive(Math.max(0, Math.min(choices.length - 1, choices.indexOf(highlighted!) + step)));

  return (
    <Dialog title="Add widget" onClose={props.onClose}>
      <form
        className="edit-search"
        onSubmit={(event) => {
          event.preventDefault();
          if (highlighted) props.onAdd(highlighted);
        }}
      >
        <input
          type="search"
          placeholder="Search widgets"
          aria-label="Search widgets"
          autoFocus
          value={query}
          onInput={(event) => {
            setQuery(event.currentTarget.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
            event.preventDefault();
            move(event.key === "ArrowDown" ? 1 : -1);
          }}
        />
      </form>
      <ul className="edit-gallery" ref={list}>
        {shown.length === 0 && <li className="sdk-muted">No widget matches "{query}"</li>}
        {shown.map(({ type, definition, fits }) => (
          <li key={type}>
            {/* Title and sizes · what it shows · where the data comes from. */}
            <button type="button" disabled={!fits} data-active={type === highlighted || undefined} onClick={() => props.onAdd(type)}>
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
