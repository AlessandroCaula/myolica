# Myolica

Your own tiled dashboard for an always-on monitor: small, live widgets that barely use any RAM or CPU, and are as easy to write as a Raycast command.

```sh
bun install
bun run dev                # http://127.0.0.1:7777 — open it fullscreen on the spare monitor
```

On first start, `config/default.json` is copied to `config/dashboard.json`. Edit that file to move, resize or
configure widgets. Open dashboards update as soon as you save.

## Writing a widget

```sh
bun run new my-widget      # creates widgets/my-widget/{widget.tsx,server.ts}
```

```tsx
// widgets/my-widget/widget.tsx: the UI (runs in the browser)
export default defineWidget<MyWidgetData, typeof settings>({
  title: "My widget",
  defaultSize: { w: 4, h: 2 },
  settings,
  Component({ data, settings }) {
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

Add `{ "id": "my-widget", "type": "my-widget", "x": 0, "y": 4, "w": 4, "h": 2 }` to `config/dashboard.json`
and restart `bun run dev`. The `widgets/` folder has real examples.

### Adapting to the panel size

The same layout runs on a laptop, a 4K monitor or a wide bar display, so widgets don't think in grid cells.
`Component` gets `size` with the panel's pixels plus a **tier** (`xs` · `s` · `m` · `l`) and a **shape**
(`wide` · `square` · `tall`). Text scales by itself (`cqh`/`cqw` units). Between tiers, show more or less with
`atLeast(size.tier, "m")` or `className="sdk-hide-below-m"`. For wide strips, wrap the parts in `<Split>` and
they go side by side.

To see every widget at many sizes:

```sh
MYOLICA_CONFIG=config/examples/sizes.json PORT=7788 bun src/server/index.ts   # then open http://127.0.0.1:7788
```
