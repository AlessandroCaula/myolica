import { useState } from "react";
import { DEFAULT_THEME, THEMES, type DashboardConfig, type DashboardSettings, type Theme } from "../../shared/protocol";
import { saveLayout } from "../api";
import { showConfig } from "../store";
import { Dialog } from "./Dialog";
import { Select } from "./Select";

const THEME_LABELS: Record<Theme, string> = {
  dark: "Dark",
  light: "Light",
  sand: "Sand",
  clay: "Clay",
  night: "Night",
  dusk: "Dusk",
  espresso: "Espresso",
  system: "Follow system",
};

/**
 * Settings for the whole dashboard (not one widget), saved in the layout file. Each change is saved at once,
 * like the system's own settings: the dialog also opens outside edit mode, where there's no Save button.
 * Only the saved settings change: a layout being edited behind it keeps its unsaved changes.
 */
export function DashboardSettingsDialog(props: { config: DashboardConfig; onClose: () => void }) {
  const settings = props.config.settings ?? {};
  const [error, setError] = useState<string>();

  const change = async (patch: DashboardSettings) => {
    const next = { ...props.config, settings: { ...settings, ...patch } };
    setError(undefined);
    try {
      await saveLayout(next);
      showConfig(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <Dialog title="Settings" onClose={props.onClose}>
      <form method="dialog" className="edit-form">
        <Select
          label="Theme"
          help={<small className="edit-help">"Follow system" switches between Light and Dark with the system's appearance.</small>}
          value={settings.theme ?? DEFAULT_THEME}
          choices={THEMES.map((theme) => ({ value: theme, label: THEME_LABELS[theme] }))}
          onChange={(value) => change({ theme: THEMES.find((theme) => theme === value) })}
        />
        <footer>
          {error && <small className="edit-error edit-status">{error}</small>}
          <button type="submit" className="edit-primary">
            Done
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
