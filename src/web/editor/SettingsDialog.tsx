import type { SettingSpec, SettingsSchema } from "../../sdk";
import { resolveSettings } from "../../sdk/settings";
import type { WidgetInstance } from "../../shared/protocol";
import { showsCard } from "../Panel";
import { widgets } from "../registry";
import { Dialog } from "./Dialog";
import { settingsOverrides } from "./draft";

/**
 * A form generated from the widget's settings schema, plus card and title. Changes apply to the layout
 * being edited right away, so the panel behind the dialog previews them.
 */
export function SettingsDialog(props: {
  instance: WidgetInstance;
  onChange: (patch: Partial<WidgetInstance>) => void;
  onClose: () => void;
}) {
  const { instance, onChange } = props;
  const definition = widgets[instance.type]?.definition;
  const schema: SettingsSchema = definition?.settings ?? {};
  const values = resolveSettings(schema, instance.settings) as Record<string, unknown>;
  const card = showsCard(instance);
  const setValue = (key: string, value: unknown) =>
    onChange({ settings: settingsOverrides(schema, { ...values, [key]: value }) });

  return (
    <Dialog title={`${definition?.title ?? instance.type} settings`} onClose={props.onClose}>
      {/* method="dialog": submitting closes the dialog natively. */}
      <form method="dialog" className="edit-form">
        <label className="edit-check">
          <input type="checkbox" checked={card} onChange={(event) => onChange({ card: event.currentTarget.checked })} />
          Show as card (title and background)
        </label>
        <label>
          Title
          <input
            type="text"
            placeholder={definition?.title}
            value={instance.title ?? ""}
            disabled={!card}
            onInput={(event) => onChange({ title: event.currentTarget.value || undefined })}
          />
        </label>
        {Object.entries(schema).map(([key, spec]) => (
          <Field key={key} name={key} spec={spec} value={values[key]} onChange={(value) => setValue(key, value)} />
        ))}
        {Object.keys(schema).length > 0 && (
          <p className="sdk-faint">Data from the server (e.g. a new location) refreshes after saving.</p>
        )}
        <footer>
          <button type="submit" className="edit-primary">
            Done
          </button>
        </footer>
      </form>
    </Dialog>
  );
}

/** One input, chosen by the setting's type. */
function Field(props: { name: string; spec: SettingSpec; value: unknown; onChange: (value: unknown) => void }) {
  const { spec, onChange } = props;
  const label = spec.label ?? props.name;
  const help = spec.description && <small className="sdk-faint">{spec.description}</small>;

  switch (spec.type) {
    case "boolean":
      return (
        <label className="edit-check">
          <input type="checkbox" checked={props.value === true} onChange={(event) => onChange(event.currentTarget.checked)} />
          {label}
          {help}
        </label>
      );
    case "select":
      return (
        <label>
          {label}
          <select value={String(props.value)} onChange={(event) => onChange(event.currentTarget.value)}>
            {spec.options.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
          {help}
        </label>
      );
    case "number":
      return (
        <label>
          {label}
          <input
            type="number"
            step="any"
            min={spec.min}
            max={spec.max}
            value={String(props.value)}
            onInput={(event) => {
              const number = event.currentTarget.valueAsNumber;
              if (Number.isFinite(number)) onChange(number);
            }}
          />
          {help}
        </label>
      );
    case "string":
      return (
        <label>
          {label}
          <input type="text" value={String(props.value)} onInput={(event) => onChange(event.currentTarget.value)} />
          {help}
        </label>
      );
  }
}
