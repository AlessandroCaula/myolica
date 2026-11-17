# <img src="src/web/logo.svg" alt="" width="40" align="top"> Myolica

Your own tiled dashboard for an always-on monitor: small, live widgets that barely use any RAM or CPU, and are easy to write: one folder, one or two files.

```sh
bun install
bun run dev                # http://127.0.0.1:7777 — open it fullscreen on the spare monitor
```

Press **E** (or hover the top-right corner and click **✎ Edit**) to rearrange the dashboard: drag widgets to move
them, drag a corner to resize, add widgets from the gallery and change their settings with ⚙. **Save** writes your
layout to `config/dashboard.json` (created from `config/default.json` on first start). You can also edit that file
by hand; open dashboards update as soon as it changes.

## The Mac app

```sh
bun run app                # builds app/macos/Myolica.app (needs Xcode's Command Line Tools: xcode-select --install)
```

Drag `Myolica.app` to Applications and open it. It shows the dashboard in its own window, keeps a menu bar icon
when the window is closed, and stops everything when you quit it. Everything it needs is inside it: it runs
without Bun or this folder, so rebuild it to get your changes.

The app keeps your files in `~/Library/Application Support/Myolica`: the layout (`dashboard.json`), the API keys
you enter in Settings (`secrets.json`), and an optional `.env`. To bring your setup from this folder, copy
`config/dashboard.json`, `config/secrets.json` and `.env` there (the ones you have), or export the layout from
Settings → Layout and import it in the app. The server's log is
`~/Library/Logs/Myolica/server.log`.

## Writing a widget

```sh
bun run new my-widget      # creates widgets/my-widget/{widget.tsx,server.ts}
```

```tsx
// widgets/my-widget/widget.tsx: the UI (runs in the browser)
export default defineWidget<MyWidgetData>()({
  title: "My widget",
  sizes: SIZES.compact,   // small 1×1 · medium 2×1 · large 2×2
  defaultSize: "large",
  settings,
  Component({ data, settings, size }) {
    if (size.name === "small") return <Stat fill value={data.value} />;
    return <Stat value={data.value} label={settings.label} />;
  },
});
```

```ts
// widgets/my-widget/server.ts: the data (runs on the server, every `interval`)
const server = defineServer({
  interval: "1m",
  async fetch({ settings, signal }: ServerContext<MyWidgetSettings>) {
    return { value: 42 };
  },
});
export default server;
export type MyWidgetData = DataOf<typeof server>;
```

Restart `bun run dev`, press **E** and add it with **+ Add widget**. The `widgets/` folder has real examples.

### Layouts by size

Like Apple's widgets, a widget has a few layouts, each with a size in grid cells, e.g. `small` 1×1 (a number),
`medium` 2×1 (+ a chart), `large` 2×2 (+ details). A panel shows the **largest layout that fits** the cells it
occupies; sizes in between keep that layout and scale it. `Component` gets it as `size.name`. Use a ready-made set
(`sizes: SIZES.compact`) or declare your own.

To see every widget at each of its layouts:

```sh
MYOLICA_CONFIG=config/examples/sizes.json PORT=7788 bun src/server/index.ts   # then open http://127.0.0.1:7788
```
