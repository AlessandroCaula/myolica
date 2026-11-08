import { useEffect, useState } from "react";
import { messageOf } from "../../shared/errors";
import type { DashboardConfig, DashboardSettings } from "../../shared/protocol";
import { importLayout, saveLayout } from "../api";
import { showConfig } from "../store";
import { showTheme } from "../theme";
import { Dialog } from "./Dialog";
import { KEYS, KeySettings } from "./KeySettings";
import { LayoutSettings, readLayout } from "./LayoutSettings";
import { ThemeSettings } from "./ThemeSettings";

/**
 * Settings for the whole dashboard (not one widget), saved in the layout file. Each change is saved at once,
 * like the system's own settings: the dialog also opens outside edit mode, where there's no Save button.
 * Only the saved settings change: a layout being edited behind it keeps its unsaved changes (an import ends that edit).
 */
/** A section Settings can open at (its element id). */
export type SettingsSection = "api-keys";

export function DashboardSettingsDialog(props: {
  config: DashboardConfig;
  /** The section to scroll to when it opens. */
  section?: SettingsSection;
  onImported: () => void;
  onClose: () => void;
}) {
  const settings = props.config.settings ?? {};
  const [status, setStatus] = useState<{ text: string; failed?: boolean }>();
  // Its heading is there from the start (its rows fill in below it), so it stays in view.
  useEffect(() => {
    if (props.section) document.getElementById(props.section)?.scrollIntoView({ block: "start" });
  }, [props.section]);

  /** Runs a save, showing its error, or `done` when it worked. */
  const report = async (task: () => Promise<void>, done?: string) => {
    setStatus(undefined);
    try {
      await task();
      if (done) setStatus({ text: done });
    } catch (err) {
      setStatus({ text: messageOf(err), failed: true });
    }
  };

  const save = (patch: DashboardSettings) =>
    report(async () => {
      const next = { ...props.config, settings: { ...settings, ...patch } };
      await saveLayout(next);
      showConfig(next);
    });

  // The server checks the file like any save; the dashboard then shows it as soon as the file is written.
  const importFile = (file: File) =>
    report(async () => {
      await importLayout(await readLayout(file));
      props.onImported();
    }, `Imported "${file.name}"`);

  // A colour being picked is only previewed: closing shows the saved theme again.
  const close = () => {
    showTheme(settings);
    props.onClose();
  };

  return (
    <Dialog title="Settings" onClose={close}>
      <form method="dialog" className="edit-form">
        <section className="edit-section">
          <h3>Appearance</h3>
          <ThemeSettings settings={settings} onChange={save} />
        </section>
        {KEYS.length > 0 && (
          <section className="edit-section" id={"api-keys" satisfies SettingsSection}>
            <h3>API keys</h3>
            <KeySettings />
          </section>
        )}
        <section className="edit-section">
          <h3>Layout</h3>
          <LayoutSettings config={props.config} onImport={importFile} />
        </section>
        <footer>
          <small className={status?.failed ? "edit-error edit-status" : "edit-help edit-status"}>{status?.text}</small>
          <button type="submit" className="edit-primary">
            Done
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
