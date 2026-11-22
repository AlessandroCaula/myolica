import { type KeyboardEvent, type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { matchesQuery } from "./search";

export type Choice = {
  value: string;
  label: string /** A heading the choice is listed under ("Europe"). */;
  group?: string;
};

/** Lists longer than this get a search box. */
const SEARCH_FROM = 12;
/** Space kept between the list and the window's edge. */
const MARGIN_PX = 8;

/**
 * The settings form's dropdown, styled like the rest of the form (a native <select> opens in the system's own
 * style). The list floats in the browser's top layer (a popover), so it neither resizes the dialog nor gets cut off
 * at its edge; it opens below the button, or above when there's more room there. Long lists
 * can be searched: every word typed must appear in the choice's label, group or value ("york" finds New York).
 * Keys: ↑ ↓ move, Enter picks, Esc closes (only the list, not the dialog).
 */
export function Select(props: {
  label: string;
  /** No visible label (e.g. in a list row): `label` is then only read out by screen readers. */
  bare?: boolean;
  help?: ReactNode;
  /** Shown while nothing is chosen. */
  placeholder?: string;
  value: string;
  choices: readonly Choice[];
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const id = useId();
  const searchable = props.choices.length > SEARCH_FROM;
  const shown = searchable ? matching(props.choices, query) : props.choices;
  const selected = props.choices.find((choice) => choice.value === props.value);

  const show = () => {
    setQuery("");
    setActive(
      Math.max(
        0,
        props.choices.findIndex((choice) => choice.value === props.value),
      ),
    );
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const pick = (choice: Choice | undefined) => {
    if (choice) props.onChange(choice.value);
    close();
  };

  // Lift the list into the top layer and put it next to the button; again when a search changes its height.
  useLayoutEffect(() => {
    const element = pop.current;
    const anchor = button.current?.getBoundingClientRect();
    if (!open || !element || !anchor) return;
    if (!element.matches(":popover-open")) {
      element.setAttribute("popover", "manual"); // closed by our own keys and clicks
      element.showPopover?.();
    }
    const below = window.innerHeight - anchor.bottom - MARGIN_PX;
    const above = anchor.top - MARGIN_PX;
    const downwards = element.offsetHeight <= below || below >= above;
    element.style.left = `${anchor.left}px`;
    element.style.width = `${anchor.width}px`;
    element.style.maxHeight = `${downwards ? below : above}px`;
    element.style.top = downwards ? `${anchor.bottom + 4}px` : "";
    element.style.bottom = downwards ? "" : `${window.innerHeight - anchor.top + 4}px`;
  }, [open, shown.length]);

  // Opening focuses the search box (or the list), and shows the chosen entry.
  useEffect(() => {
    if (!open) return;
    (root.current?.querySelector<HTMLElement>(".edit-select-search") ?? list.current)?.focus({ preventScroll: true });
  }, [open]);
  // Keep the highlighted entry in view. Scrolls only the list: scrollIntoView could scroll the dialog too, which closes it.
  useEffect(() => {
    const box = list.current;
    const item = box?.querySelector<HTMLElement>("[data-active]");
    if (!box || !item) return;
    const heading = box.querySelector<HTMLElement>(".edit-select-group")?.offsetHeight ?? 0;
    if (item.offsetTop - heading < box.scrollTop) box.scrollTop = item.offsetTop - heading;
    else if (item.offsetTop + item.offsetHeight > box.scrollTop + box.clientHeight)
      box.scrollTop = item.offsetTop + item.offsetHeight - box.clientHeight;
  }, [open, active, query]);

  // A click anywhere else closes it, and so does scrolling the dialog (the list would stay behind).
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onScroll = (event: Event) => {
      if (!pop.current?.contains(event.target as Node)) setOpen(false);
    };
    const onResize = () => setOpen(false);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const keys: Record<string, () => void> = {
      ArrowDown: () => setActive((i) => Math.min(shown.length - 1, i + 1)),
      ArrowUp: () => setActive((i) => Math.max(0, i - 1)),
      Enter: () => pick(shown[active]),
      // Only the list closes: the dialog must not see this Esc.
      Escape: close,
      Tab: () => setOpen(false),
    };
    const action = keys[event.key];
    if (!action) return;
    if (event.key !== "Tab") {
      event.preventDefault();
      event.stopPropagation();
    }
    action();
  };

  let lastGroup: string | undefined;
  return (
    <div ref={root} className={props.bare ? "edit-select" : "edit-field edit-select"}>
      {!props.bare && <span id={`${id}-label`}>{props.label}</span>}
      <button
        ref={button}
        type="button"
        className="edit-select-button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={props.bare ? undefined : `${id}-label`}
        aria-label={props.bare ? props.label : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={(event) => {
          if (!open && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
            event.preventDefault();
            show();
          }
        }}
      >
        <span className={selected || props.value ? "sdk-ellipsis" : "sdk-ellipsis sdk-muted"}>
          {selected?.label ?? (props.value || props.placeholder)}
        </span>
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        // biome-ignore lint/a11y/noStaticElementInteractions: catches the arrow keys and Enter from the search field and the list (ARIA listbox)
        <div ref={pop} className="edit-select-pop" onKeyDown={onKeyDown}>
          {searchable && (
            <input
              type="search"
              className="edit-select-search"
              placeholder="Search"
              aria-label={`Search ${props.label}`}
              aria-controls={`${id}-list`}
              value={query}
              onInput={(event) => {
                setQuery(event.currentTarget.value);
                setActive(0);
              }}
            />
          )}
          <ul
            ref={list}
            id={`${id}-list`}
            // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: the ARIA listbox pattern: a list of options
            role="listbox"
            tabIndex={-1}
            aria-labelledby={props.bare ? undefined : `${id}-label`}
            aria-label={props.bare ? props.label : undefined}
          >
            {shown.length === 0 && <li className="edit-select-empty">Nothing matches “{query}”</li>}
            {shown.map((choice, index) => {
              const heading = choice.group !== lastGroup ? choice.group : undefined;
              lastGroup = choice.group;
              return [
                heading && (
                  <li key={`group-${heading}`} role="presentation" className="edit-select-group">
                    {heading}
                  </li>
                ),
                // biome-ignore lint/a11y/useFocusableInteractive: options are chosen with the keys handled on the popup, as an ARIA listbox does
                // biome-ignore lint/a11y/useKeyWithClickEvents: the same: Enter on the popup picks the highlighted option
                <li
                  key={choice.value}
                  // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: the ARIA listbox pattern: each item is an option
                  role="option"
                  aria-selected={choice.value === props.value}
                  data-active={index === active || undefined}
                  onPointerMove={() => setActive(index)}
                  onClick={() => pick(choice)}
                >
                  {choice.label}
                </li>,
              ];
            })}
          </ul>
        </div>
      )}
      {props.help}
    </div>
  );
}

function matching(choices: readonly Choice[], query: string): readonly Choice[] {
  if (!query.trim()) return choices;
  return choices.filter((choice) => matchesQuery(`${choice.label} ${choice.group ?? ""} ${choice.value}`, query));
}
