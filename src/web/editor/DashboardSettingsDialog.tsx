import { useState } from "react";
import { messageOf } from "../../shared/errors";
import type { DashboardConfig, DashboardSettings } from "../../shared/protocol";
import { saveLayout } from "../api";
import { showConfig } from "../store";
import { showTheme } from "../theme";
import { Dialog } from "./Dialog";
import { ThemeSettings } from "./ThemeSettings";

/**
 * Settings for the whole dashboard (not one widget), saved in the layout file. Each change is saved at once,
 * like the system's own settings: the dialog also opens outside edit mode, where there's no Save button.
 * Only the saved settings change: a layout being edited behind it keeps its unsaved changes.
 */
export function DashboardSettingsDialog(props: { config: DashboardConfig; onClose: () => void }) {
  const settings = props.config.settings ?? {};
  const [error, setError] = useState<string>();

  const save = async (patch: DashboardSettings) => {
    const next = { ...props.config, settings: { ...settings, ...patch } };
    setError(undefined);
    try {
      await saveLayout(next);
      showConfig(next);
    } catch (err) {
      setError(messageOf(err));
    }
  };

  // A colour being picked is only previewed: closing shows the saved theme again.
  const close = () => {
    showTheme(settings);
    props.onClose();
  };

  return (
    <Dialog title="Settings" onClose={close}>
      <form method="dialog" className="edit-form">
        <ThemeSettings settings={settings} onChange={save} />
        <footer>
          <small className="edit-error edit-status">{error}</small>
          <button type="submit" className="edit-primary">
            Done
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
