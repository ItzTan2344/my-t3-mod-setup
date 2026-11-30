# my-t3-mod-setup

Small visual mod for T3 Code, delivered as a T3 theme. It doesn't modify the T3 app and doesn't touch the agents.

- **Compact layout**: tighter line height and spacing in chat; font size unchanged.
- **Composer border beam**: a light that travels around the message box while an agent is working.
- **Sidebar beam**: a sweep under working threads in the sidebar, amber when a thread needs approval.
- **53-week heatmap**: prompts you sent per day, under the composer on the new-thread page. Themes are CSS only, so each build bakes a snapshot of T3's database into the theme ([`src/heatmap.mjs`](src/heatmap.mjs)). `npm run watch` keeps it live: it rebuilds when you send a prompt or the day changes, and T3 reloads the theme file by itself within seconds. It only reads T3's database, and idles while T3 is closed. `npm run autostart` starts it hidden at Windows login (`npm run autostart -- --remove` undoes that).

Colors come from the base theme. Everything except the heatmap is in [`src/mod.css`](src/mod.css).

## Install / rebuild

```sh
npm run build
```

Choose any installed file-based theme by its regular name in Appearance. The watcher integrates new and updated themes in place. Existing + mod copies still work. To restore a pristine theme, stop the watcher and reimport the original. Built-in modes without a theme file are outside this workflow.

To limit a build or watcher to one theme, pass its file name without the extension, e.g. `npm run build -- jellyfish`. Rebuild after editing `src/mod.css`.

## Share a theme

Installed JSON files contain your personal heatmap. To share the palette and mod styling without the activity snapshot, export to a new file outside the watched themes folder.

```sh
npm run export -- jellyfish jellyfish-share.json
```

## After a T3 update

```sh
npm run check
```

This opens T3's web UI in a hidden Chrome (`src/dev.mjs`) and confirms every hook `mod.css` relies on still exists.
Run it while some thread is working, so the "agent is working" hooks can be checked too.
Fix anything marked ❌ in `mod.css`, rebuild, then bump `TESTED_T3_VERSION` in `src/check.mjs`.

The first run needs pairing: `npm run dev -- --headed`, then paste a pairing token from T3's settings. The pairing is kept in `.dev-profile/`, which git ignores.
