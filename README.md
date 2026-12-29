<p align="center">
  <img src="src/web/logo.svg" alt="" width="96">
</p>

<h1 align="center">Myolica</h1>

<p align="center">
  Your own tiled dashboard for an always-on monitor.<br>
  Live, lightweight widgets · no account · everything stays on your computer.
</p>

<p align="center">
  <a href="https://github.com/AlessandroCaula/myolica/releases/latest"><img src="https://img.shields.io/github/v/release/AlessandroCaula/myolica?label=release" alt="Latest release"></a>
  <a href="https://github.com/AlessandroCaula/myolica/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/AlessandroCaula/myolica/ci.yml?branch=main&label=CI" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/AlessandroCaula/myolica" alt="MIT licence"></a>
  <img src="https://img.shields.io/badge/platform-macOS-lightgrey" alt="Platform: macOS">
</p>

<p align="center">
  <a href="#getting-started">Download</a> ·
  <a href="#features">Features</a> ·
  <a href="#widgets">Widgets</a> ·
  <a href="#write-your-own-widget">Write a widget</a>
</p>

<p align="center">
  <img src=".github/readme/hero.webp" alt="Myolica's first-run board: clock, weather, CPU, memory, a note, calendar, daylight, time progress, system, to-do, news, currency, stocks and music charts">
</p>

## Features

- **Live widgets.** Weather, news, calendar, system stats, stocks, football and more: each one updates by itself,
  only while it's on screen.
- **Arrange it your way.** Press **E** (**⌘E** in the Mac app), then drag widgets to move them, drag a corner to
  resize, and add new ones from the gallery. Each widget shows more as it gets bigger.
- **One board per screen.** A laptop, a portrait monitor and a big desk screen each get a board that fits them.
- **Themes.** Seven built-in themes, or follow the system's light and dark mode, or make your own colours; three
  text sizes.
- **Lightweight.** Nothing runs while no dashboard is open, and a widget that isn't shown fetches nothing.
- **Private by design.** No account and no cloud: your layout and keys stay on your computer, and only your computer
  can reach the dashboard.

## Arrange it your way

Drag a corner to make any widget bigger or smaller: it picks the layout that fits, and shows more as it grows. Here
are five widgets, each at a few sizes.

<p align="center">
  <img src=".github/readme/sizes.webp" alt="Weather, electricity prices, stocks, calendar and to-dos, each grouped at several sizes, from a 1×1 tile to a 4×1 strip and a 2×2 panel">
</p>

## Themes

<p align="center">
  <img src=".github/readme/themes.webp" alt="The same board in four themes: night, light, sand and espresso">
</p>

## Getting started

### The Mac app

1. Download **Myolica.dmg** from the [latest release](https://github.com/AlessandroCaula/myolica/releases/latest), open
   it and drag **Myolica** onto **Applications**. It needs macOS 14 or later on Apple silicon (M1 or newer).
2. Open it. The app isn't signed by Apple, so the first time macOS says it can't verify it: click **Done** (not Move
   to Trash), open **System Settings → Privacy & Security**, click **Open Anyway** and confirm. You only do this once.

The app shows the dashboard in its own window, keeps a menu bar icon when the window is closed (the widgets pause
and most of its memory is freed until you open it again), and stops everything when you quit it. Your layout, API
keys and an optional `.env` live in `~/Library/Application Support/Myolica`; the server's log is
`~/Library/Logs/Myolica/server.log`.

### From source

You need [Bun](https://bun.sh) 1.4 or later.

```sh
git clone https://github.com/AlessandroCaula/myolica.git
cd myolica
bun install
bun run start              # then open http://127.0.0.1:7777, in a window or full screen on a second monitor
```

Your layout is saved in `config/dashboard.json`. To build the Mac app yourself, run `bun run app` (it needs Xcode's
Command Line Tools: `xcode-select --install`); a locally built app opens without the warning above.

Linux should work but hasn't been tested yet; a Linux download is planned.

## Using it

- **Edit the layout:** press **E** (**⌘E** in the Mac app, which works even while typing), or hover the top-right
  corner and click **✎ Edit layout**. Drag widgets to move them, drag a corner to resize, add widgets with
  **+ Add widget** and change a widget's settings with its **⚙**. **Save** keeps the board for this screen's size.
- **Settings:** your location (used by weather and daylight when they have none of their own), the
  theme, the text size, your API keys, and exporting or importing the whole layout.
- **By hand:** the layout is one JSON file. Edit it while the dashboard is open, and every screen updates as you save.

## Widgets

Click a widget to see it at each of its sizes.

<!-- widgets:start (written by `bun run readme`) -->

<details>
<summary><b>Calendar</b> · Today's date, this week and this month, with week numbers.</summary>

<img src=".github/readme/widgets/calendar.webp" alt="The Calendar widget at each of its sizes">

**Sizes:** small 1×1, medium 2×1, large 2×2

| Setting | What it does |
|---|---|
| Week starts on | The first day of each week's row. |
| Show week numbers | Each week's number in the year, before its row. |

</details>

<details>
<summary><b>Clock</b> · The time and date, here or in another time zone.</summary>

<img src=".github/readme/widgets/clock.webp" alt="The Clock widget at each of its sizes">

**Sizes:** small 1×1, medium 2×1, large 2×2

| Setting | What it does |
|---|---|
| Show seconds | The seconds after the minutes, ticking. |
| 12-hour clock | The time as "3:45 PM" instead of "15:45". |
| Time zone | The city whose time to show. |

</details>

<details>
<summary><b>Countdown</b> · Days left until a date you care about.</summary>

<img src=".github/readme/widgets/countdown.webp" alt="The Countdown widget at each of its sizes">

**Sizes:** small 1×1, medium 2×1, large 2×2

| Setting | What it does |
|---|---|
| Name | What you're counting down to, shown with the days left. |
| Date | The date, optionally with a time; month and day alone repeat every year. |

</details>

<details>
<summary><b>CPU</b> · CPU usage now, its recent history and the load per core.</summary>

<img src=".github/readme/widgets/cpu.webp" alt="The CPU widget at each of its sizes">

**Data:** This computer<br>
**Sizes:** small 1×1, medium 2×1, large 2×2

</details>

<details>
<summary><b>Currency</b> · Exchange rates over the last 30 days, with a converter.</summary>

<img src=".github/readme/widgets/currency.webp" alt="The Currency widget at each of its sizes">

**Data:** European Central Bank (Frankfurter)<br>
**Sizes:** small 1×1, tall 1×2, medium 2×1, large 2×2, wide 4×1

| Setting | What it does |
|---|---|
| From | The currency to convert from. |
| Currencies | Currencies to convert to, from the ones the European Central Bank publishes. |

</details>

<details>
<summary><b>Daylight</b> · Sunrise, sunset and how long the day is.</summary>

<img src=".github/readme/widgets/daylight.webp" alt="The Daylight widget at each of its sizes">

**Data:** Calculated on this computer (places: Open-Meteo)<br>
**Sizes:** small 1×1, medium 2×1, large 2×2

| Setting | What it does |
|---|---|
| Location | A place, with the country when the name is ambiguous; empty for your location (Settings → General). |

</details>

<details>
<summary><b>Electricity</b> · Hourly European electricity prices before taxes, cheapest hours.</summary>

<img src=".github/readme/widgets/electricity.webp" alt="The Electricity widget at each of its sizes">

**Data:** Energy-Charts (licence depends on the zone); exchange rates: ECB via Frankfurter<br>
**Sizes:** small 1×1, tall 1×2, medium 2×1, wide 3×1, large 2×2, full 4×2

| Setting | What it does |
|---|---|
| Country or zone | A European country (the price zone of its capital) or another of its zones; automatic follows this computer's time zone. |
| Show prices in | The zone's own currency (e.g. PLN for Poland), converted at the European Central Bank's daily rate, or euro, the currency prices are set in. |

</details>

<details>
<summary><b>Focus timer</b> · Focus and break periods, started with a click (Pomodoro).</summary>

<img src=".github/readme/widgets/focus-timer.webp" alt="The Focus timer widget at each of its sizes">

**Sizes:** small 1×1, medium 2×1, large 2×2

| Setting | What it does |
|---|---|
| Name | Shown on the widget, to tell timers apart: one per screen, or one per kind of work. |
| Focus (minutes) | How long each focus lasts. |
| Break (minutes) | Starts by itself when a focus ends; after it, the timer waits for you. |
| Sound | Two short tones when a focus or a break ends. |

</details>

<details>
<summary><b>Football</b> · Your team's results, next matches and league table.</summary>

<img src=".github/readme/widgets/football.webp" alt="The Football widget at each of its sizes">

**Data:** football-data.org, or ESPN (unofficial)<br>
**Sizes:** small 1×1, tall 1×2, medium 2×1, wide 3×1, large 2×2, full 4×2<br>
**API key:** [football-data.org](https://www.football-data.org/client/register) (`FOOTBALL_DATA_KEY` in `.env`), optional. Official results, fixtures and tables. Without it the widget uses ESPN.

| Setting | What it does |
|---|---|
| Team | A club in the top league of Italy, England, Spain, Germany, France, the Netherlands, Portugal or Brazil, or in MLS. |

</details>

<details>
<summary><b>Memory</b> · Memory in use, as Activity Monitor counts it, and its history.</summary>

<img src=".github/readme/widgets/memory.webp" alt="The Memory widget at each of its sizes">

**Data:** This computer<br>
**Sizes:** small 1×1, medium 2×1, large 2×2

</details>

<details>
<summary><b>Music charts</b> · The most played songs, worldwide or by country.</summary>

<img src=".github/readme/widgets/music-charts.webp" alt="The Music charts widget at each of its sizes">

**Data:** Spotify (through kworb.net, unofficial), or Deezer<br>
**Sizes:** small 1×1, tall 1×2, medium 2×1, large 2×2

| Setting | What it does |
|---|---|
| Charts | "Global", or a country by name or two-letter code ("Italy", "Japan", "gb"). |

</details>

<details>
<summary><b>Network</b> · Download and upload speed, IP address and history.</summary>

<img src=".github/readme/widgets/network.webp" alt="The Network widget at each of its sizes">

**Data:** This computer<br>
**Sizes:** small 1×1, medium 2×1, large 2×2

</details>

<details>
<summary><b>News</b> · The latest headlines from your feeds; click one to open it.</summary>

<img src=".github/readme/widgets/news.webp" alt="The News widget at each of its sizes">

**Data:** Your RSS/Atom feeds<br>
**Sizes:** medium 2×1, large 2×2

| Setting | What it does |
|---|---|
| Feeds | RSS or Atom feed addresses; the name is shown on the feed's headlines. |

</details>

<details>
<summary><b>Note</b> · A note you type straight into the panel.</summary>

<img src=".github/readme/widgets/note.webp" alt="The Note widget at each of its sizes">

**Sizes:** small 1×1, large 2×2

</details>

<details>
<summary><b>Pull requests</b> · Your pull requests, review requests and issues.</summary>

<img src=".github/readme/widgets/pull-requests.webp" alt="The Pull requests widget at each of its sizes">

**Data:** GitHub or Codeberg<br>
**Sizes:** small 1×1, tall 1×2, medium 2×1, large 2×2, full 4×2<br>
**API key:** [GitHub](https://github.com/settings/personal-access-tokens/new) (`MYOLICA_GITHUB_TOKEN` in `.env`), needed for GitHub. A fine-grained, read-only token: Pull requests, Issues, Actions and Commit statuses.<br>
**API key:** [Codeberg](https://codeberg.org/user/settings/applications) (`MYOLICA_CODEBERG_TOKEN` in `.env`), needed for Codeberg. An access token with two permissions, both Read: issue and repository.

| Setting | What it does |
|---|---|
| Service | Where your pull requests are. |
| Assigned issues | Open issues assigned to you, besides the pull requests. |
| Merged in the last (days) | Shows your recently merged pull requests, up to 90 days back. |

</details>

<details>
<summary><b>Site monitor</b> · Whether your sites and services are up, and how fast.</summary>

<img src=".github/readme/widgets/site-monitor.webp" alt="The Site monitor widget at each of its sizes">

**Data:** Your sites, and the services' status pages<br>
**Sizes:** small 1×1, tall 1×2, medium 2×1, wide 3×1, large 2×2, full 4×2

| Setting | What it does |
|---|---|
| Sites | Web addresses to check, also local ones (http://192.168.1.20:8123). |
| Services | Services whose own status page is read: up, degraded or down, in their words. |
| Other status pages | Status pages of other services (made with Statuspage). |
| Problems first | What's down or degraded comes first; off keeps the order above. |

</details>

<details>
<summary><b>Stocks</b> · Prices and changes of stocks, funds and currencies, today or over time.</summary>

<img src=".github/readme/widgets/stocks.webp" alt="The Stocks widget at each of its sizes">

**Data:** Yahoo Finance (unofficial)<br>
**Sizes:** small 1×1, tall 1×2, medium 2×1, large 2×2, wide 4×1

| Setting | What it does |
|---|---|
| Period | What the charts and changes cover: today since the market opened, or a longer time. |
| Symbols | Yahoo Finance symbols: stocks ("AAPL"), funds ("IWDA.AS"), indices ("^GSPC"), currencies ("EURUSD=X"). |

</details>

<details>
<summary><b>System</b> · Your computer: model, chip, memory, uptime, disk and battery.</summary>

<img src=".github/readme/widgets/system.webp" alt="The System widget at each of its sizes">

**Data:** This computer<br>
**Sizes:** small 1×1, medium 2×1, large 2×2, full 4×2

</details>

<details>
<summary><b>Time progress</b> · How much of today, this week, month and year has passed.</summary>

<img src=".github/readme/widgets/time-progress.webp" alt="The Time progress widget at each of its sizes">

**Sizes:** small 1×1, tall 1×2, medium 2×1, large 2×2

| Setting | What it does |
|---|---|
| Periods | Day, Week, Month, Year, or your own span as "start to end" (the end day included) with a name. |
| Week starts on | The day the week's progress starts from. |

</details>

<details>
<summary><b>To-do list</b> · Tasks you add, tick off and reorder in the panel.</summary>

<img src=".github/readme/widgets/todo.webp" alt="The To-do list widget at each of its sizes">

**Sizes:** small 1×1, tall 1×2, medium 2×1, large 2×2

</details>

<details>
<summary><b>Weather</b> · Weather now, by the hour and for the next days.</summary>

<img src=".github/readme/widgets/weather.webp" alt="The Weather widget at each of its sizes">

**Data:** Open-Meteo<br>
**Sizes:** small 1×1, tall 1×2, medium 2×1, wide 3×1, large 2×2, forecast 3×2, details 3×3, full 4×3

| Setting | What it does |
|---|---|
| Units | Temperature, wind and rain in metric or imperial units; automatic follows this computer's time zone. |
| Locations | Places, with the country when the name is ambiguous; the name, if given, is shown instead of the place; none for your location (Settings → General). |

</details>

<!-- widgets:end -->

## API keys, privacy and security

- **API keys.** Most widgets need no key. Football works better with a free football-data.org key, and Pull requests
  needs a GitHub token. Enter them in **Settings → API keys**, or in `.env`. They're saved on your computer only
  (readable by your user alone), never in the layout or an export, and never sent to the page.
- **Only your computer can reach it.** The dashboard listens on `127.0.0.1`, and refuses requests that don't come from
  this computer or that come from another website open in your browser.
- **What it contacts.** Each widget fetches only from the service named under it in the list above, and only while
  it's on screen. Sources marked *unofficial* aren't public APIs: they may stop working and have their own terms.
  Two of them are on the first board: Stocks (Yahoo Finance) and Music charts (kworb.net, with covers from Spotify);
  remove those widgets if you'd rather not contact them. The page itself loads nothing from the internet.
- **Found a security problem?** Please report it privately, as [SECURITY.md](SECURITY.md) explains.

## Write your own widget

A widget is one folder with one or two files: the panel in React-style code, and an optional server part that fetches
its data. `bun run new my-widget` creates a working one. The [contributor guide](CONTRIBUTING.md) explains the rest.

## Licence

[MIT](LICENSE). Built with the help of [Claude Code](https://claude.com/claude-code).
