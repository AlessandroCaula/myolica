import { type KeyboardEvent, useEffect, useState } from "react";
import { WebLink } from "../../sdk/components";
import { readStored, store } from "../../sdk/storage";
import { messageOf } from "../../shared/errors";
import type { DashboardConfig, DashboardSettings } from "../../shared/protocol";
import { DEFAULT_TEXT_SIZE } from "../../shared/text-size";
import { importLayout, loadVersion, saveLayout } from "../api";
import { showConfig } from "../store";
import { showTheme } from "../theme";
import { Dialog } from "./Dialog";
import { KEYS, KeySettings } from "./KeySettings";
import { LayoutSettings, readLayout } from "./LayoutSettings";
import { LocationField } from "./LocationField";
import { SettingGroup } from "./SettingRows";
import { TextSizeField } from "./TextSizeField";
import { ThemeSettings } from "./ThemeSettings";

/** Settings' tabs, in order (API keys only when some widget can use one). */
const TABS = [
  { id: "general", label: "General" },
  ...(KEYS.length > 0 ? [{ id: "api-keys", label: "API keys" } as const] : []),
  { id: "layout", label: "Layout" },
] as const;
export type SettingsSection = (typeof TABS)[number]["id"];

/** The last tab shown, remembered in this browser (not under useStoredState's prefix: no widget owns it). */
const TAB_KEY = "myolica-settings-tab";
const lastTab = (): SettingsSection | undefined => TABS.find((tab) => tab.id === readStored(TAB_KEY))?.id;

/**
 * Settings for the whole dashboard (not one widget), saved in the layout file. Each change is saved at once,
 * like the system's own settings: the dialog also opens outside edit mode, where there's no Save button.
 * Only the saved settings change: a layout being edited behind it keeps its unsaved changes (an import ends that edit).
 */
export function DashboardSettingsDialog(props: {
  config: DashboardConfig;
  /** The tab to open at (otherwise the last one shown). */
  section?: SettingsSection;
  onImported: () => void;
  onClose: () => void;
}) {
  const settings = props.config.settings ?? {};
  const [status, setStatus] = useState<{ text: string; failed?: boolean }>();
  const [tab, setTab] = useState<SettingsSection>(() => props.section ?? lastTab() ?? "general");
  const show = (next: SettingsSection) => {
    setTab(next);
    store(TAB_KEY, next);
  };
  // Arrow keys move between tabs, like the system's own (the moved-to tab takes the focus).
  const moveTab = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = TABS[(TABS.findIndex((t) => t.id === tab) + step + TABS.length) % TABS.length]!.id;
    show(next);
    document.getElementById(`settings-tab-${next}`)?.focus();
  };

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
    <Dialog title="Settings" onClose={close} className="edit-dialog-tabbed">
      <form method="dialog" className="edit-form edit-tabbed">
        <div className="edit-tabs" role="tablist" aria-orientation="vertical" onKeyDown={moveTab}>
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`settings-tab-${id}`}
              aria-selected={id === tab}
              aria-controls="settings-panel"
              tabIndex={id === tab ? 0 : -1}
              onClick={() => show(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <section className="edit-tab-panel" id="settings-panel" role="tabpanel" aria-labelledby={`settings-tab-${tab}`}>
          {tab === "general" && (
            <>
              <SettingGroup>
                <LocationField value={settings.location} onChange={(location) => save({ location })} />
              </SettingGroup>
              <SettingGroup title="Appearance">
                <ThemeSettings settings={settings} onChange={save} />
                {/* The default is left out of the file, like every other default. */}
                <TextSizeField
                  value={settings.textSize}
                  onChange={(textSize) => save({ textSize: textSize === DEFAULT_TEXT_SIZE ? undefined : textSize })}
                />
              </SettingGroup>
            </>
          )}
          {tab === "api-keys" && <KeySettings />}
          {tab === "layout" && <LayoutSettings config={props.config} onImport={importFile} />}
        </section>
        <footer>
          <Version />
          <small className={status?.failed ? "edit-error edit-status" : "edit-help edit-status"}>{status?.text}</small>
          <button type="submit" className="edit-primary">
            Done
          </button>
        </footer>
      </form>
    </Dialog>
  );
}

/** Where every release is, with what changed: to compare with the version shown. */
const RELEASES = "https://github.com/AlessandroCaula/myolica/releases";

/** Myolica's version, next to Done: for bug reports, and to tell whether a release is newer. */
function Version() {
  const [version, setVersion] = useState<string>();
  useEffect(() => {
    loadVersion().then(setVersion, () => {});
  }, []);
  if (!version) return null;
  return (
    <p className="edit-version">
      Myolica {version} · <WebLink href={RELEASES}>Releases</WebLink>
    </p>
  );
}
