import { type ReactNode, useState } from "react";
import { formatNamedList, parseNamedList } from "../../sdk/settings";
import { Select } from "./Select";

type Row = { name: string; value: string };

/**
 * A list setting (feeds, places, symbols…) as one row per item: optional name, value, move and remove buttons,
 * and "+ Add …". The rows are kept here, not read back from the saved text: a new row is still empty, and empty
 * rows aren't saved.
 */
export function ListField(props: {
  label: string;
  help: ReactNode;
  item: string;
  named: boolean;
  placeholder?: string;
  /** When given, each row's value is picked from these (each once) instead of typed. */
  options?: readonly string[];
  optionLabel?: (value: string) => string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [rows, setRows] = useState<Row[]>(() =>
    parseNamedList(props.value).map(({ name = "", value }) => ({ name, value })),
  );
  const update = (next: Row[]) => {
    setRows(next);
    props.onChange(formatNamedList(next));
  };
  const edit = (index: number, patch: Partial<Row>) =>
    update(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  const move = (index: number, by: number) => {
    const next = [...rows];
    const [row] = next.splice(index, 1);
    next.splice(index + by, 0, row!);
    update(next);
  };

  return (
    <fieldset className="edit-list">
      <legend>{props.label}</legend>
      {rows.map((row, index) => (
        <div key={index} className={props.named ? "edit-list-row edit-list-named" : "edit-list-row"}>
          {props.named && (
            <input
              type="text"
              aria-label="Name"
              placeholder="Name"
              value={row.name}
              onInput={(event) => edit(index, { name: event.currentTarget.value })}
            />
          )}
          {props.options ? (
            <Select
              bare
              label={props.item}
              placeholder={`Choose a ${props.item}`}
              value={row.value}
              choices={props.options
                .filter((option) => option === row.value || !rows.some((other) => other.value === option))
                .map((option) => ({ value: option, label: props.optionLabel?.(option) ?? option }))}
              onChange={(value) => edit(index, { value })}
            />
          ) : (
            <input
              type="text"
              aria-label={props.item}
              placeholder={props.placeholder}
              value={row.value}
              onInput={(event) => edit(index, { value: event.currentTarget.value })}
            />
          )}
          <button
            type="button"
            className="edit-icon"
            aria-label="Move up"
            disabled={index === 0}
            onClick={() => move(index, -1)}
          >
            ↑
          </button>
          <button
            type="button"
            className="edit-icon"
            aria-label="Move down"
            disabled={index === rows.length - 1}
            onClick={() => move(index, 1)}
          >
            ↓
          </button>
          <button
            type="button"
            className="edit-icon"
            aria-label="Remove"
            onClick={() => update(rows.filter((_, i) => i !== index))}
          >
            ✕
          </button>
        </div>
      ))}
      <button type="button" className="edit-list-add" onClick={() => setRows([...rows, { name: "", value: "" }])}>
        + Add {props.item}
      </button>
      {props.help}
    </fieldset>
  );
}
