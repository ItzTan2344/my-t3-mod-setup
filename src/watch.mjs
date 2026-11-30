// Keeps the heatmap live: rebuilds the mod theme whenever you send a prompt or the day changes.
// T3 reloads the theme file on its own, so the grid updates within seconds. Idle while T3 is closed.
// `npm run autostart` starts it hidden at Windows login.
// Usage: node src/watch.mjs <base-theme-id>
import { connect } from 'node:net';
import { build } from './build.mjs';
import { readCounts, promptCount } from './heatmap.mjs';

const base = process.argv[2];
if (!base) { console.error('Usage: node src/watch.mjs <base-theme-id>'); process.exit(1); }
const POLL_MS = 15_000; // ponytail: polling a read-only query; fs.watch on the WAL if this ever matters

const T3_PORT = Number(process.env.T3_PORT || 3773);
// A bare TCP connect: lighter than fetch, which loads Node's whole HTTP client into memory.
const t3Running = () => new Promise(res => {
  const s = connect(T3_PORT, '127.0.0.1', () => { s.destroy(); res(true); });
  s.setTimeout(2000, () => { s.destroy(); res(false); });
  s.on('error', () => res(false));
});

let last = '';
async function tick() {
  if (!(await t3Running())) return;
  try {
    const key = `${promptCount()}|${new Date().toDateString()}`; // one count(*) per tick; full read only on change
    if (key === last) return;
    build(base, readCounts());
    last = key;
    console.log(`${new Date().toLocaleTimeString()} rebuilt (${key})`);
  } catch (e) { console.error(`${new Date().toLocaleTimeString()} ${e.message}`); } // T3 busy or theme missing: try again next tick
}
tick();
setInterval(tick, POLL_MS);
