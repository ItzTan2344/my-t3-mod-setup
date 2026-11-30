// Keeps the heatmap live: rebuilds the mod theme whenever you send a prompt or the day changes.
// T3 reloads the theme file on its own, so the grid updates within seconds. Idle while T3 is closed.
// `npm run autostart` starts it hidden at Windows login.
// Usage: node src/watch.mjs <base-theme-id>
import { connect } from 'node:net';
import { build, snapshot, sources, themeStamp } from './build.mjs';
import { promptCount } from './heatmap.mjs';

const base = process.argv[2];
const POLL_MS = 15_000; // ponytail: polling a read-only query; fs.watch on the WAL if this ever matters

const T3_PORT = Number(process.env.T3_PORT || 3773);
// A bare TCP connect: lighter than fetch, which loads Node's whole HTTP client into memory.
const t3Running = () => new Promise(res => {
  const s = connect(T3_PORT, '127.0.0.1', () => { s.destroy(); res(true); });
  s.setTimeout(2000, () => { s.destroy(); res(false); });
  s.on('error', () => res(false));
});

const processed = new Map();
let activity;
let heatmap;
async function tick() {
  if (!(await t3Running())) return;
  try {
    let key;
    try { key = promptCount() + '|' + new Date().toDateString(); }
    catch { key = 'unavailable'; }
    if (activity !== key || (heatmap === null && key !== 'unavailable')) {
      heatmap = key === 'unavailable' ? null : snapshot();
      activity = key;
    }
    const ids = new Set(sources(base));
    for (const id of processed.keys()) if (!ids.has(id)) processed.delete(id);
    for (const id of ids) {
      try {
        const stamp = themeStamp(id)[1];
        const last = processed.get(id);
        if (last?.stamp === stamp && (last.failed || last.heatmap === heatmap)) continue;
        try { build(id, heatmap); }
        catch (error) {
          if (error instanceof SyntaxError || error instanceof TypeError || error instanceof RangeError)
            processed.set(id, { stamp, failed: true });
          throw error;
        }
        // Use the input stamp so an external save immediately after build is seen next tick.
        processed.set(id, { stamp, heatmap });
      } catch (error) { console.error(id + ': ' + error.message); }
    }
  } catch (e) { console.error(`${new Date().toLocaleTimeString()} ${e.message}`); } // T3 busy or theme missing: try again next tick
}
tick();
setInterval(tick, POLL_MS);
