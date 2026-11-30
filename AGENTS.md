# AGENTS.md

This file provides guidance to coding agents when working with code in this repository.

## What this is

A visual mod for T3 Code, shipped as a **T3 theme** (it never patches the T3 app). Zero dependencies; plain Node ESM, requires Node >= 24.2 (uses global `WebSocket`, `node:sqlite`, `import.meta.main`). There is no test suite or linter.

## Commands

```sh
npm run build      # integrate the mod into installed themes in place
npm run export -- jellyfish jellyfish-share.json  # share without the personal heatmap
npm run watch      # rebuild on new prompt / day change (15s poll, idles while T3 is closed)
npm run autostart  # register watcher hidden at Windows login (-- --remove to undo)
npm run check                        # after a T3 update: verify every selector mod.css relies on still exists
npm run dev -- --headed              # first-time pairing of the hidden dev Chrome (token from T3 settings)
node src/heatmap.mjs                 # standalone self-test/preview of the heatmap
```

Themes live in `~/.t3/userdata/themes/`; T3 hot-reloads a theme file when it changes, so a rebuild needs no T3 restart. Rebuild after editing `mod.css`.

## Architecture

- `src/build.mjs` — core. Reads the base theme JSON, strips any previous `/* ===== t3-mod ===== … ===== /t3-mod ===== */` block from its `css`, appends `mod.css` with the heatmap CSS injected before the end marker, and updates the same theme file. Idempotent; throws over T3's 100,000-char CSS limit.
- `src/mod.css` — all static styling (compact layout, composer border beam, sidebar working/approval beam), wrapped in the marker comments above (the markers are load-bearing for `build.mjs`). Animations use animated SVG masks rather than per-element CSS animations, deliberately, for CPU cost.
- `src/heatmap.mjs` — themes are CSS-only, so the heatmap is a **snapshot baked into CSS at build time**. Reads prompt counts read-only from T3's SQLite (`~/.t3/userdata/statev2.sqlite`), exports `grid`, `readCounts`, `promptCount`, `heatmapCss`. Attached to the new-thread page `h1` (`[data-chat-composer-stack] h1`), shared by both new-thread pages.
- `src/watch.mjs` — keeps the snapshot live: checks T3 is up via a bare TCP connect (port `T3_PORT`, default 3773), compares prompt count + date, calls `build()` on change. `autostart.mjs` installs it as a Startup entry.
- `src/check.mjs` + `dev.mjs` + `cdp.mjs` + `t3.mjs` — update-compat checker. Launches a hidden Chrome (profile in `.dev-profile/`, git-ignored, holds the pairing), talks to it via a minimal CDP client, and asserts each selector in `HOOKS` exists (`live: true` hooks only exist while a thread is working, so run it while an agent is running; `draft: true` only on the new-thread page). `t3.mjs` reads the installed T3 version out of `app.asar`.

## Workflow notes

- T3 selectors/aria-labels are the fragile contract. When T3 updates: `npm run check`, fix ❌ items in `mod.css`, rebuild, then bump `TESTED_T3_VERSION` in `src/check.mjs`.
- T3 runs one theme at a time; build and watch discover installed theme files by default. Each retains its original name and ID.
