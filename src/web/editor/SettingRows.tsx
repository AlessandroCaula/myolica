// Settings laid out like the system's own (and Raycast's): rows grouped in cards, each row with its name and a line
// of help on the left and its control on the right.

import { useId, type ReactNode } from "react";

/** A card of rows, with an optional heading and a line about them above it. */
export function SettingGroup(props: { title?: string; help?: ReactNode; children: ReactNode }) {
  return (
    <section className="edit-group">
      {props.title && <h3>{props.title}</h3>}
      {props.help && <p className="edit-help">{props.help}</p>}
      <div className="edit-group-rows">{props.children}</div>
    </section>
  );
}

/**
 * One setting: its name and help, and the control, which gets the name's id (`labelId`) to point its
 * `aria-labelledby` at. `below`: more of the same setting under it, part of the row (a theme's editor).
 */
export function SettingRow(props: { label: string; help?: ReactNode; below?: ReactNode; children: (labelId: string) => ReactNode }) {
  const labelId = useId();
  return (
    <div className="edit-row">
      <div className="edit-row-text">
        <span id={labelId}>{props.label}</span>
        {props.help && <small className="edit-help">{props.help}</small>}
      </div>
      <div className="edit-row-control">{props.children(labelId)}</div>
      {props.below && <div className="edit-row-below">{props.below}</div>}
    </div>
  );
}
