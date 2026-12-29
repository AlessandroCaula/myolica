# Contributing to Myolica

This guide is for anyone changing Myolica, above all for writing a widget, whether you're a person or a coding agent.

**Want a widget just for you?** Write it in your copy of Myolica, rebuild the app, and keep it there: you don't
need to send it to anyone. **Want to share it, or improve Myolica itself?** Open a pull request (see the end).

> **Coding agents:** the rules below are requirements, not suggestions. Before writing a widget, read two existing
> widgets in `widgets/` that work like the one you're making, and copy their patterns.

## What matters most

Myolica sits on an always-on monitor next to real work, all day. When two goals conflict, the earlier one wins:

1. **Footprint.** RAM and CPU are features (see the budget under [Speed and memory](#speed-and-memory)).
2. **Writing widgets is easy.** One folder, one or two files, normal React code, no changes to the host.
3. **Flexibility.** Layouts, settings, new widget types.
4. **More features.**

Widgets are trusted code: there's no sandbox and no way to load widgets from outside this
repository.

## Setting up

You need [Bun](https://bun.sh) 1.4 or later.

```sh
bun install
bun run dev          # the dashboard at http://127.0.0.1:7777, reloading as you edit
bun run check        # formatting and lint, the types and the tests (*.test.ts, next to the code they test)
bun run format       # formats the code and sorts the imports (Biome; editors with its extension do it on save)
```

`bun run dev` uses your own layout, `config/dashboard.json`. To test without touching it, run a second server with
another layout: `MYOLICA_CONFIG=config/examples/sizes.json PORT=7788 bun src/server/index.ts`. Widgets are built
into the Mac app, so it shows a new one after `bun run app`.

## Your first widget

```sh
bun run new my-widget                 # a widget with a server part
bun run new my-widget --client-only   # one that runs only in the browser
```

This creates `widgets/my-widget/` with a working widget. Restart `bun run dev`, press **E** on the dashboard and add
it with **+ Add widget**. From then on, every save shows at once. There's nothing to register: the folder is the
widget, and its name (kebab-case) is the widget's type.

- **`widget.tsx`** draws it, in the browser. It default-exports `defineWidget<Data>()({...})`: title, texts, layouts,
  settings and a `Component`.
- **`server.ts`** (optional) gets the data, on the server. It default-exports `defineServer({...})` with an `interval`
  and a `fetch` that returns the data, and exports its type: `export type XData = DataOf<typeof server>`.
- Helpers without UI can go in extra files in the folder (`weather/forecast.ts`).

Imports between the two files:

- `widget.tsx` may only `import type` from `./server`: a normal import would ship server code to the browser.
- `server.ts` imports the settings type from `./widget` (`fetch({ settings }: ServerContext<MySettings>)`), and may
  import plain values too, like a key's name. `widget.tsx` is safe to load on the server, as long as it doesn't touch
  `window` or `document` at the top level.

Real widgets to copy from:

| Widget | Shows how to |
|---|---|
| `countdown` | Run only in the browser, with a tested helper file |
| `memory` | Show a number with its history (`MetricView`) |
| `news` | Load a list from several sources, one failing without hiding the others (`loadEach`) |
| `weather` | Use a place, and the dashboard's location when none is set (`findPlace`) |
| `currency` | Switch between configured things by clicking a name (`useChoice`) |
| `note` | Save a setting from inside the panel (`updateSettings`) |
| `football` | Use an API key, and fall back to a second source |

### How it runs

`fetch` runs on its interval only while an open dashboard shows the widget. Its result goes to the page only when it
changed, and only that widget's panel re-renders. If `fetch` throws, the panel shows the message and keeps the last
good data, and it's retried soon. `fetch` gets `ctx`: the `settings`, a `signal` to pass on, a per-instance `state`,
the dashboard's `location`, and `secret(name)` / `reportKey(name, accepted)` for API keys.

### The SDK

Import from `@myolica/sdk` in `widget.tsx`, and from `@myolica/sdk/server` only in `server.ts`. Each export has a
comment in `src/sdk/` saying how to use it. The main ones:

- **Components:**
  - Numbers and charts: `Stat` (the main number), `MetricView`, `Sparkline`, `Meter`, `Change`, `Dot`.
  - Lists: `KeyValue`, `List`, `QuoteColumn` / `QuoteRow` (prices with their change).
  - Clicks and links: `TextButton`, `NextButton`, `WebLink`.
  - Problems: `FailedNote`.
- **Hooks:** `useNow(step)`, `useElementSize()`, `useStoredState`, `useChoice`.
- **Helpers:** `formatBytes` / `formatPercent` / `formatChange` / `formatDuration` / `formatAge` /
  `formatTime` (always 24-hour), `localDay`, `tip(text)`, `parseNamedList`, `toneFor`, `growingSize`.
- **CSS classes:** `sdk-text-xs` … `sdk-text-2xl`, `sdk-muted`, `sdk-faint`, `sdk-row`, `sdk-col`, `sdk-spread`,
  `sdk-fill`, `sdk-list-fill`, `sdk-ellipsis`, `sdk-hover` + `sdk-hover-only`.
- **Server:**
  - Fetching: `fetchJson(url, signal, headers?)`, `fetchJsonPage` (one page of a longer list, with the total),
    `fetchText`, `postJson` (they throw `HttpError` with its `status`), `BROWSER_HEADERS`.
  - Commands: `run(cmd, signal)`.
  - Several sources (or several requests to one) and places: `parseNamedList`, `loadEach`, `findPlace`, `rememberSearches`.
  - Images and region: `proxyImage`, `localZone()`.
  - Demos: `seededRandom(seed)` (see `demo` below).

## The rules

They keep the widgets looking and behaving alike, and the dashboard light.

**The SDK first.** Before writing a helper, look in `src/sdk/` for one that already does it, and use that. When a
second widget needs the same code, move it into the SDK instead of copying it.

### Texts

- **`description`:** one line (about 60 characters at most) saying what the widget shows, e.g. "Your team's results,
  next matches and league table." No source, no instructions.
- **`source`:** where the data comes from, shown as "Data: …", e.g. "Open-Meteo", or "This computer" for local stats.
  Left out when there's no data (clock, note).
- **A setting's `description`:** what to enter.
  - For lists: what one item is, what its name shows, and `Click the name on the widget to switch.` when it can.
  - For one-per-widget settings: `One X per widget: add another widget for more.`
  - Last: `Example: "…".`
- **Error messages:** short and readable. They're shown on the dashboard.

### Settings

- Declared with `defineSettings` and typed with `InferSettings`; the settings form is generated from them. Each has
  a `type`, a `default`, a `label` and a `description`. Types: `string`, `number` (`min`, `max`), `boolean`, `select`
  (`options`), `list` (`item`, `named`, `placeholder`, `options`) and `timeZone`. Details in `src/sdk/settings.ts`.
- Changed from inside the panel (typing a note): `updateSettings(patch)`, debounced, never on every key press. Mark
  the setting `hidden: true` when the widget is the only place to edit it.
- **Several items** (feeds, symbols): a `type: "list"` setting, read with `parseNamedList`. Load them with `loadEach`
  and show failures with `<FailedNote>`.
- **Codes from a fixed list** (currencies, zones) are picked, not typed: `type: "select"` or a list's `options`, with
  `optionLabel`; `type: "timeZone"` for time zones.
- **A place:** turned into coordinates with `findPlace`. Leave the widget's own place empty by default, and use the
  dashboard's location (`ctx.location`) then.
- **API keys:** declared in the widget's `keys` by a name nobody has set for something else (not `GITHUB_TOKEN`, which
  many shells already export: `MYOLICA_GITHUB_TOKEN`), with `service`, `purpose`, `signup` (a link) and `required` when
  the widget can't work without it, and `onlyWith` when only some settings use it (see `widgets/pull-requests/`). The
  user enters it in Settings → API keys. Read it with `ctx.secret(name)`, never `process.env`, and call
  `ctx.reportKey(name, false)` when the service refuses it (`true` when it works). Never send a key, or anything
  containing it, to the browser, and never log it.

### Data

- Return only what the UI needs: round numbers, slice arrays.
- Nothing that changes on every run without a visible effect (uptime in seconds, exact bytes): it defeats the
  "only when it changed" check. Send a fixed reference (the boot time) and count in the browser, or round.
- Always pass `ctx.signal` to `fetchJson()`, `run()` and the like.
- `ctx.state` lasts across runs and across changes to the widget's settings, so a history isn't lost when a site is
  added. Drop what the new settings no longer need (the site monitor forgets removed sites).
- Remote images go through `proxyImage(url)` (web addresses only; anything else gives no picture): the page never
  loads remote files itself.
- React to a status (a rate limit, a refused key) with `err instanceof HttpError && err.status === 429`, never by
  reading the message.
- Pick the longest `interval` that feels right (users can shorten it). Set `minInterval` when faster would hit an
  API's limits or run a command too often.
- **`demo` (optional):** invented sample data for the README's pictures, used instead of `fetch` only by
  `bun run readme`. Add one when the widget needs an API key (its real data would be someone's own), when its service
  limits requests, or when it shows a history that takes minutes to fill. Never real data; times relative to `now`;
  `seededRandom` for noise that stays the same between runs. See `widgets/pull-requests/demo.ts` and `widgets/cpu/`.

### Look

- **Building blocks first:** SDK components and `sdk-*` classes before custom UI. Inline styles for small tweaks;
  widgets have no CSS files.
- **Colours** only from the theme (`var(--muted)`, `var(--ok)`, `var(--accent)`…, in `src/web/styles.css`), never
  hard-coded: users pick themes.
- **Text sizes** only from the type scale, never a pixel number:
  - `xs` captions
  - `sm` secondary text
  - `md` list rows
  - `base` normal text
  - `lg` a name in a roomy layout
  - `xl` / `2xl` the main value of a fixed layout

  Users can make all text smaller or larger, so code that measures text reads its real size.
- **Weights:** 500 for main values, 600 to stand out, 300 only for very large thin numbers.
- **Spacing:** only 0, 2, 4, 6, 8, 12, 16 or 24 px. 2 inside one item, 4–6 inside a group, 8 between rows, 12 side by
  side, 16–24 between large columns. A test checks both scales.

### Layouts

- A widget declares named layouts in grid cells, and a panel shows the largest that fits, as `size.name`. Choose
  content only by `size.name`, never by pixels.
- Use a preset where one fits: `SIZES.compact` (small, medium, large), `SIZES.compactTall` (+ tall, for lists),
  `SIZES.compactTallWide` / `compactTallRow` (+ wide, for a sequence like hours or prices). Several layouts may show
  the same view when there's nothing more to add.
- **Names mean the same everywhere:**
  - `small` 1×1
  - `medium` 2×1
  - `tall` one column
  - `wide` one row
  - `large` 2×2
  - `full` the biggest, 4×2 and up
- **A bigger panel gets more room, never bigger text.**
  - Extra room shows more content first: `<List fill>` / `sdk-list-fill` show as many whole rows as fit.
  - Otherwise the rows spread over it (`sdk-spread`).
  - Only a layout's single big number grows: `<Stat>`, or `fontSize: growingSize("lg", 30, 20)`. That's 30 % of
    the panel's height or 20 % of its width, whichever is smaller, never below `lg` from the type scale. Pick the
    floor so the content still fits with Large text: usually `lg` in a layout one cell tall, `xl` in a taller one.
    Text beside the number can use `em` to follow it. A test fails on a growing size written by hand.
  - Clock and Calendar are the exception: the time and the month are the whole panel, so all their text grows.
- **Fill with information, not decoration:** don't stretch a chart to fill room.

### Interaction

- **Choices:**
  - Per-viewer view choices: `useStoredState`.
  - Clickable text: `<TextButton>`.
  - Switching between configured things: `useChoice` + `<NextButton>`.
- **Dates:** a day without a time ("2026-11-03") becomes a date with `localDay`, never `new Date(…)`, which would
  read it as midnight UTC (the day before in some zones). Full timestamps are fine as they are.
- **Hover:** data hover text with `{...tip("15:00 · 12.3 € cent/kWh")}`. Hover only adds detail, because nobody touches
  the monitor: nothing may be reachable by hover alone.
- **Downloaded content is data, never code:**
  - No `innerHTML`.
  - Links through `<WebLink>`.
  - Commands as fixed argument lists.

### Speed and memory

- **No timers that run forever in the browser:**
  - no `requestAnimationFrame` loops
  - no endless CSS animations
  - no polling: the server pushes
- **Running commands:** not more often than every 5 s; prefer `node:os` / `node:fs`. In the browser, `useNow` with the
  largest step that works.
- **Budget:** under 80 MB of server memory and 0.5 % of one core with a dashboard open; under 10 MB of browser memory.
- **Dependencies:** a new one needs a reason the platform can't cover. Never:
  - UI kits or CSS frameworks
  - date libraries (use `Intl`)
  - utility or state libraries

## Testing

1. **Every layout:** add your widget to a test layout in `config/examples/`, at each of its layouts: an entry in
   `widgets` (`id`, `type`, `settings`) per instance, and its place on the board in `boards[0].widgets` (`id`, `x`,
   `y`, `w`, `h` in cells). When the 12×6 board is full, start a new `sizes-<name>.json`. Run it on another port and
   screenshot it:

   ```sh
   MYOLICA_CONFIG=config/examples/sizes-extra.json PORT=7788 bun src/server/index.ts
   bun run screenshot out.png --url='http://127.0.0.1:7788/?grid=12x6' --width=1920 --height=1080
   ```

   Look at the image: text fits, nothing overlaps, bigger panels show more. Add `--click=<selector>` or
   `--hover=<selector>` to test interaction. Screenshots need Google Chrome; for another Chromium-based browser (Edge,
   Brave, Chromium), put `CHROME_PATH=/path/to/browser` before the command.
2. **Logic** (parsing, dates, what's picked) gets a `*.test.ts` next to it. Screens are checked with screenshots.
3. **Checks:** `bun run check` passes. It includes formatting and lint: run `bun run format` first, and CI refuses
   code that isn't formatted the same way.
4. **The README:** a new widget, a changed title, description, source, layout or setting, or a widget that looks
   different needs `bun run readme --images`. It rewrites the README's widget list and retakes the pictures (about
   4 min); look at the new ones before committing. CI only checks that the list is current and every picture
   exists (`bun run readme --check`), not that the pictures are.

## Changing the rest of Myolica

The host is in `src/`:

- `sdk/`: the widget API
- `server/`: the server, the scheduler, the layout file
- `web/`: the page and edit mode
- `shared/`: what both sides use

Two rules matter most:

- **Layout changes go through the layout file.** Edit mode and widgets save to it, and the file watcher updates every
  dashboard. Never add a second path.
- **Security:**
  - The server listens on `127.0.0.1` only.
  - Every `/api` route is wrapped in `local()`.
  - Every write endpoint goes through `refuseWrite()` (`src/server/guard.ts`).

Code style: TypeScript strict with no `any`, function components and hooks (Preact, written as normal React), named
exports. Comments explain why, not what. Nothing may break on Linux or Windows.

## Pull requests

- Work on a branch named after the change, and open a pull request into `main`.
- Commit messages: `type: short summary` (`feat`, `fix`, `docs`, `refactor`, `test`, `chore`…).
- Fill in the template, with screenshots of each layout for anything visible.
- CI (typecheck, tests, build) must be green before merging.

## Releases

The maintainer publishes them: set `version` in `package.json`, merge into `main`, then push a matching tag
(`git tag v1.0.0 && git push origin v1.0.0`). `.github/workflows/release.yml` checks it, builds Myolica.app on macOS
and attaches **Myolica.dmg** to a new GitHub release. To try the build first, push the same version with a
suffix (`v1.1.0-rc.1`): it makes a pre-release, with no version change needed.
