// How the layout file is written: by the server when saving, and by the page when exporting a copy, so both look alike.

import type { DashboardConfig } from "./protocol";

/** The layout as the file's text, readable by hand: one widget per line, then each board with one placement per line. */
export function formatConfig({ version, cell, gap, settings, widgets, boards, lastSettings }: DashboardConfig): string {
  const list = (items: readonly unknown[], indent: string) =>
    items.map((item) => `${indent}${JSON.stringify(item)}`).join(",\n");
  const boardLines = boards.map(
    ({ widgets: placed, ...size }) =>
      `    {"columns": ${size.columns}, "rows": ${size.rows}, "widgets": [\n${list(placed, "      ")}\n    ]}`,
  );
  // One line per type, like the widgets.
  const remembered = lastSettings
    ? `,\n  "lastSettings": {\n${Object.entries(lastSettings)
        .map(([type, values]) => `    ${JSON.stringify(type)}: ${JSON.stringify(values)}`)
        .join(",\n")}\n  }`
    : "";
  return `{\n  "version": ${version},\n  "cell": ${JSON.stringify(cell)},\n  "gap": ${gap},\n${settings ? `  "settings": ${JSON.stringify(settings)},\n` : ""}  "widgets": [\n${list(widgets, "    ")}\n  ],\n  "boards": [\n${boardLines.join(",\n")}\n  ]${remembered}\n}\n`;
}
