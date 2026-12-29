import { useEffect, useState } from "react";
import type { KeySpec, SettingSpec, SettingsSchema } from "../../sdk";
import { type Duration, parseDuration } from "../../sdk/duration";
import { resolveSettings, settingsOverrides } from "../../sdk/settings";
import { messageOf } from "../../shared/errors";
import type { WidgetInstance } from "../../shared/protocol";
import { refreshWidget } from "../api";
import { showsCard } from "../Panel";
import { widgets } from "../registry";
import { useWidgetState } from "../store";
import { Dialog } from "./Dialog";
import { NOT_SET, useKeyStatus } from "./KeySettings";
import { ListField } from "./ListField";
import { Select } from "./Select";
import { TimeZoneField } from "./TimeZoneField";

/**
 * A form generated from the widget's settings schema, plus card and title. Changes apply to the layout
 * being edited right away, so the panel behind the dialog previews them.
 */
export function SettingsDialog(props: {
  instance: WidgetInstance;
  onChange: (patch: Partial<WidgetInstance>) => void;
  /** Opens Settings, where API keys are entered. */
  onOpenKeys: () => void;
  onClose: () => void;
}) {
  const { instance, onChange } = props;
  const entry = widgets[instance.type];
  const definition = entry?.definition;
  const schema: SettingsSchema = definition?.settings ?? {};
  const values = resolveSettings(schema, instance.settings) as Record<string, unknown>;
  /** The settings the form shows: hidden ones are edited on the widget itself. */
  const fields = Object.entries(schema).filter(([, spec]) => !spec.hidden);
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
          <IntervalField value={instance.interval} {...entry.server} onChange={(interval) => onChange({ interval })} />
        )}
        {fields.map(([key, spec]) => (
          <Field key={key} name={key} spec={spec} value={values[key]} onChange={(value) => setValue(key, value)} />
        ))}
        {/* Only widgets whose settings feed their server part: the new data arrives after saving. */}
        {entry?.server && fields.length > 0 && (
          <p className="edit-help">Settings that change the data (e.g. a new location) apply after you save.</p>
        )}
        {definition?.keys && <KeyNote keys={definition.keys} settings={values} onOpen={props.onOpenKeys} />}
        {definition?.source && <p className="edit-source">Data: {definition.source}</p>}
        {entry?.server && <LastFailure id={instance.id} />}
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

/** The API keys the widget can use with its settings, and whether each is set: they're entered in Settings, shared by every widget. */
function KeyNote(props: { keys: Record<string, KeySpec>; settings: Record<string, unknown>; onOpen: () => void }) {
  const { status } = useKeyStatus();
  if (!status) return null;
  const open = (text: string) => (
    <button type="button" className="edit-link" onClick={props.onOpen}>
      {text}
    </button>
  );
  const used = Object.entries(props.keys).filter(([, { onlyWith = {} }]) =>
    Object.entries(onlyWith).every(([setting, value]) => props.settings[setting] === value),
  );
  return (
    <>
      {used.map(([name, spec]) => {
        const key = status[name] ?? NOT_SET;
        if (key.set === "missing") {
          return (
            <p key={name} className="edit-help">
              {spec.required ? `Needs a ${spec.service} key.` : `Works better with a free ${spec.service} key.`}{" "}
              {open("Add it in Settings → API keys")}
            </p>
          );
        }
        if (key.refused) {
          return (
            <p key={name} className="edit-error">
              {spec.service} refused your key{spec.required ? "." : ": the widget works without it."}{" "}
              {open("Check it in Settings → API keys")}
            </p>
          );
        }
        return (
          <p key={name} className="edit-help">
            Using your {spec.service} key ✓
          </p>
        );
      })}
    </>
  );
}

/**
 * Why the widget's last update failed, while it still shows older data: on the panel that's only the red dot's
 * hover text, and nothing may be reachable by hover alone. Goes away by itself when an update works.
 */
function LastFailure({ id }: { id: string }) {
  const state = useWidgetState(id);
  if (!state?.error || state.data === undefined) return null;
  // Services' explanations often end with a full stop already.
  return (
    <p className="edit-error">
      Last update failed: {state.error.replace(/\.$/, "")}. The widget shows the last data it got.
    </p>
  );
}

/** How the last "Refresh now" went: waiting for it, done, still running past its time limit, or why not. */
type RefreshStatus = { state: "waiting" } | { state: "done" } | { state: "running" } | { state: "failed"; why: string };

/** How long "Updated" stays before it goes; a failure stays, so it can be read. */
const DONE_SHOWN_MS = 3000;

/** Fetches the widget's data now, with its saved settings, and says how it went; the panel shows the new data. */
function RefreshButton({ id }: { id: string }) {
  const [status, setStatus] = useState<RefreshStatus>();
  useEffect(() => {
    if (status?.state !== "done") return;
    const timer = setTimeout(() => setStatus(undefined), DONE_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [status]);
  const refresh = () => {
    setStatus({ state: "waiting" });
    refreshWidget(id).then(
      (end) => setStatus({ state: end }),
      (err: unknown) => setStatus({ state: "failed", why: messageOf(err) }),
    );
  };
  const text = {
    waiting: "Refreshing…",
    done: "Updated ✓",
    running: "Still running: the data shows when it arrives",
    failed: status?.state === "failed" ? status.why : "",
  };
  return (
    <>
      <button type="button" onClick={refresh} disabled={status?.state === "waiting"}>
        Refresh now
      </button>
      <small className={`edit-help edit-status${status ? ` edit-status-${status.state}` : ""}`} role="status">
        {status && text[status.state]}
      </small>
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
          options={spec.options}
          optionLabel={spec.optionLabel}
          value={String(props.value)}
          onChange={onChange}
        />
      );
    case "boolean":
      return (
        <label className="edit-check">
          <input
            type="checkbox"
            checked={props.value === true}
            onChange={(event) => onChange(event.currentTarget.checked)}
          />
          {label}
          {help}
        </label>
      );
    case "select":
      return (
        <Select
          label={label}
          help={help}
          value={String(props.value)}
          choices={spec.options.map((option) => ({ value: option, label: spec.optionLabel?.(option) ?? option }))}
          onChange={onChange}
        />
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
    <Select
      label="Update every"
      value={value}
      choices={[
        { value: "", label: `${props.interval} (default)` },
        ...choices.map((choice) => ({ value: choice, label: choice })),
      ]}
      onChange={(choice) => props.onChange((choice as Duration) || undefined)}
    />
  );
}
