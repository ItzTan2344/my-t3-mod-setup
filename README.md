# my-t3-mod-setup

Small visual mod for T3 Code, delivered as a T3 theme. It doesn't modify the T3 app and doesn't touch the agents.

- **Compact layout**: tighter line height and spacing in chat; font size unchanged.
- **Composer border beam**: a light that travels around the message box while an agent is working.
- **Sidebar beam**: a sweep under working threads in the sidebar, amber when a thread needs approval.

Colors come from the base theme. All of it is in [`src/mod.css`](src/mod.css).

## Install / rebuild

```sh
npm run build -- astral-reverie   # merge mod.css into an installed theme → "<base>-mod"
```

Then choose **Astral Reverie + mod** in T3's appearance settings. To remove the mod, switch back to the original theme.
Rebuild after editing `mod.css` or after the base theme changes. T3 runs one theme at a time, so a different theme needs its own build.

## After a T3 update

```sh
npm run check
```

This opens T3's web UI in a hidden Chrome (`src/dev.mjs`) and confirms every hook `mod.css` relies on still exists.
Run it while some thread is working, so the "agent is working" hooks can be checked too.
Fix anything marked ❌ in `mod.css`, rebuild, then bump `TESTED_T3_VERSION` in `src/check.mjs`.

The first run needs pairing: `npm run dev -- --headed`, then paste a pairing token from T3's settings. The pairing is kept in `.dev-profile/`, which git ignores.
