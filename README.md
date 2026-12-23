# opencode-quotanerf

An **unofficial** [OpenCode](https://opencode.ai) plugin for [QuotaNerf](https://quotanerf.micr.dev), the community project that tracks how much work a Codex, Claude Code or Antigravity subscription quota buys over time.

> **Credit:** QuotaNerf, its data, its method and its collector are the work of [Microck](https://github.com/Microck) and the [QuotaNerf contributors](https://github.com/Microck/quotanerf). This plugin only brings them into the OpenCode terminal. It is not affiliated with or endorsed by them.

![The QuotaNerf dashboard inside OpenCode, with a trend chart and a table of plans](docs/screenshot.png)

## What it does

Type `/quotanerf` to open the dashboard. It opens as a side panel in a session and as a full page elsewhere.

- Estimated API value of one full quota window, compared with its 7-day baseline
- Trend chart of the cautious (Q25) and median (Q50) estimates
- Community alerts about possible cuts
- A table of every tracked plan
- Optional controls for the QuotaNerf collector

| Key | Action |
| --- | --- |
| `p` / `t` / `w` / `r` | Next provider / plan / quota window / time range |
| `u` | Update the data |
| `c` | Collector: preview, sync, start or pause sharing |
| `↑` / `↓` | Scroll |
| `esc` | Close |

## What it does not do

- **It does not measure your OpenCode usage.** QuotaNerf collects from Codex, Claude Code and Antigravity only.
- It does not show how much of your own quota is left. The numbers are community estimates.

## Install

Requires OpenCode 2.5.1 or later. The collector controls also need Node.js (`npx`) on the machine that runs the OpenCode server.

```sh
opencode plugin add git+https://github.com/Rubenlagolopez/opencode-quotanerf.git
```

Then type `/quotanerf`. To remove it, run `opencode plugin remove` with the same address.

Tested on Linux with OpenCode 2.5.1 and 2.6.7. Reports from macOS and Windows are welcome.

## Privacy

- Opening the dashboard requests public data from `quotanerf.micr.dev`, every 5 minutes while it is open. It sends the plan you are viewing, and the server sees your IP address.
- The collector runs only when you press `c`. The first use downloads the `quotanerf` package from npm.
- **Sharing stays as it is until you change it.** Starting it asks for confirmation first. QuotaNerf then uploads plan, model, token counts, quota percentages, session times and a random install ID, and adds a reader to the Claude Code status line. If a recent reading is missing, it may start Claude Code in safe mode to read `/usage`. According to QuotaNerf, it never sends prompts, code, file names or credentials. See [their documentation](https://github.com/Microck/quotanerf/tree/main/packages/cli#readme) for the details.
- Commands run on the machine that hosts the OpenCode server, which may not be the one you are typing on.
- Removing this plugin does not remove the collector. Run `npx quotanerf uninstall` for that.

## Development

Requires Node.js 24 or later.

```sh
npm install
npm run check
npm test
```

To try local changes, add the folder's path to `plugins` in `~/.config/opencode/opencode.json`.

## Licence

[MIT](LICENSE). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for QuotaNerf's licence.
