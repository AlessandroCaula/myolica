import { useState } from "react";
import type { SettingSpec, SettingsSchema } from "../../sdk";
import { parseDuration, type Duration } from "../../sdk/duration";
import { resolveSettings, settingsOverrides } from "../../sdk/settings";
import type { WidgetInstance } from "../../shared/protocol";
import { refreshWidget } from "../api";
import { showsCard } from "../Panel";
import { widgets } from "../registry";
import { Dialog } from "./Dialog";
import { ListField } from "./ListField";
import { TimeZoneField } from "./TimeZoneField";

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
  const entry = widgets[instance.type];
  const definition = entry?.definition;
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
        {entry?.server && (
          <IntervalField
            value={instance.interval}
            {...entry.server}
            onChange={(interval) => onChange({ interval })}
          />
        )}
        {Object.entries(schema).map(([key, spec]) => (
          <Field key={key} name={key} spec={spec} value={values[key]} onChange={(value) => setValue(key, value)} />
        ))}
        {/* Only widgets whose settings feed their server part: the new data arrives after saving. */}
        {entry?.server && Object.keys(schema).length > 0 && (
          <p className="edit-help">Settings that change the data (e.g. a new location) apply after you save.</p>
        )}
        {definition?.source && <p className="edit-source">Data: {definition.source}</p>}
        <footer>
          {entry?.server && <RefreshButton id={instance.id} />}
          <button type="submit" className="edit-primary">
            Done
          </button>
        </footer>
      </form>
    </Dialog>
  );
}

/** Fetches the widget's data now, with its saved settings; the panel shows it when it arrives. */
function RefreshButton({ id }: { id: string }) {
  const [status, setStatus] = useState<string>();
  const refresh = () => {
    setStatus("Refreshing…");
    refreshWidget(id).then(
      () => setStatus("Updating now"),
      (err: unknown) => setStatus(err instanceof Error ? err.message : String(err)),
    );
  };
  return (
    <>
      <button type="button" onClick={refresh}>
        Refresh now
      </button>
      <small className="edit-help edit-status">{status}</small>
    </>
  );
}

/** One input, chosen by the setting's type. */
function Field(props: { name: string; spec: SettingSpec; value: unknown; onChange: (value: unknown) => void }) {
  const { spec, onChange } = props;
  const label = spec.label ?? props.name;
  const help = spec.description && <small className="edit-help">{spec.description}</small>;

  switch (spec.type) {
    case "timeZone":
      return <TimeZoneField label={label} help={help} value={String(props.value)} onChange={onChange} />;
    case "list":
      return (
        <ListField
          label={label}
          help={help}
          item={spec.item}
          named={spec.named === true}
          placeholder={spec.placeholder}
          value={String(props.value)}
          onChange={onChange}
        />
      );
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
          {spec.multiline ? (
            <textarea rows={6} value={String(props.value)} onInput={(event) => onChange(event.currentTarget.value)} />
          ) : (
            <input type="text" value={String(props.value)} onInput={(event) => onChange(event.currentTarget.value)} />
          )}
          {help}
        </label>
      );
  }
}

const INTERVALS: readonly Duration[] = ["1s", "2s", "5s", "10s", "30s", "1m", "5m", "15m", "30m", "1h", "6h", "24h"];

/** How often the widget's server part updates: its own default, or a choice no faster than it allows. */
function IntervalField(props: {
  value: Duration | undefined;
  interval: Duration;
  minInterval?: Duration;
  onChange: (value: Duration | undefined) => void;
}) {
  const fastest = parseDuration(props.minInterval ?? "1s");
  const sameAsDefault = (value: Duration) => parseDuration(value) === parseDuration(props.interval);
  const choices = INTERVALS.filter((choice) => parseDuration(choice) >= fastest && !sameAsDefault(choice));
  // A saved value equal to the default (e.g. "5s", or "60s" for "1m") shows as the default.
  const value = props.value && !sameAsDefault(props.value) ? props.value : "";
  // Keep a hand-written value from the config file selectable.
  if (value && !choices.includes(value)) choices.push(value);
  return (
    <label>
      Update every
      <select
        value={value}
        onChange={(event) => props.onChange((event.currentTarget.value as Duration) || undefined)}
      >
        <option value="">{props.interval} (default)</option>
        {choices.map((choice) => (
          <option key={choice}>{choice}</option>
        ))}
      </select>
    </label>
  );
}
