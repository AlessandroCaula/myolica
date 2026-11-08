// The Layout section of Settings: save a copy of the layout file (a backup, or to move it to another computer),
// or replace the dashboard with one. API keys aren't in the layout (see src/server/secrets.ts), so a copy is safe to share.

import { useRef } from "react";
import { formatConfig } from "../../shared/config-file";
import type { DashboardConfig } from "../../shared/protocol";

/** Downloads the layout as the file the server writes. A data: link: no object URL to clean up afterwards. */
function exportLayout(config: DashboardConfig) {
  // en-CA writes dates as "2026-11-03", in local time.
  const today = new Date().toLocaleDateString("en-CA");
  const link = document.createElement("a");
  link.href = `data:application/json;charset=utf-8,${encodeURIComponent(formatConfig(config))}`;
  link.download = `myolica-layout-${today}.json`;
  link.click();
}

/** A chosen file's layout, still unchecked: the server validates it when it's saved. */
export async function readLayout(file: File): Promise<unknown> {
  try {
    return JSON.parse(await file.text());
  } catch {
    throw new Error(`"${file.name}" isn't a layout file`);
  }
}

export function LayoutSettings(props: { config: DashboardConfig; onImport: (file: File) => void }) {
  const picker = useRef<HTMLInputElement>(null);

  const chosen = (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = ""; // the same file can be chosen again
    if (!file) return;
    const replace = `Replace this dashboard with "${file.name}"? Its widgets, boards and settings take the place of the ones you have now.`;
    if (window.confirm(replace)) props.onImport(file);
  };

  return (
    <>
      <p>Your widgets, boards and settings in one file: a backup, or a way to move them to another computer.</p>
      <div className="edit-actions">
        <button type="button" onClick={() => exportLayout(props.config)}>
          Export
        </button>
        <button type="button" onClick={() => picker.current?.click()}>
          Import…
        </button>
        <input
          ref={picker}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(event) => chosen(event.currentTarget)}
        />
      </div>
    </>
  );
}
