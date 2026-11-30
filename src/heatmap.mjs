// 53-week activity heatmap (prompts you sent per day), baked into the theme CSS at build time.
// CSS can't read data, so each build is a snapshot; src/watch.mjs rebuilds on new prompts to keep it live.
import { DatabaseSync } from 'node:sqlite';
import { homedir } from 'node:os';
import { join } from 'node:path';

const DB = join(homedir(), '.t3', 'userdata', 'statev2.sqlite');
const WEEKS = 53, CELL = 9, GAP = 2, STEP = CELL + GAP;
const dayKey = d => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; // local time

// counts: Map dayKey -> n. Returns { weeks: 53 columns (Sunday first) of 7 levels 0-4, -1 = future day; total }.
export function grid(counts, today = new Date()) {
  const nonzero = [...counts.values()].filter(n => n > 0).sort((a, b) => a - b);
  const q = f => nonzero[Math.floor((nonzero.length - 1) * f)] ?? Infinity;
  const cuts = [q(0.25), q(0.5), q(0.75)];
  const level = n => (n <= 0 ? 0 : 1 + cuts.filter(c => n > c).length);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay() - (WEEKS - 1) * 7);
  let total = 0;
  const weeks = Array.from({ length: WEEKS }, (_, w) => Array.from({ length: 7 }, (_, d) => {
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d);
    if (day > today) return -1;
    const n = counts.get(dayKey(day)) || 0;
    total += n;
    return level(n);
  }));
  return { weeks, total };
}

const USER_MSGS = "from orchestration_v2_projection_messages where role = 'user'";
function query(fn, db = DB) {
  const conn = new DatabaseSync(db, { readOnly: true });
  try { return fn(conn); } finally { conn.close(); }
}
export const promptCount = () => query(c => c.prepare(`select count(*) n ${USER_MSGS}`).get().n);
export const readCounts = () => query(c => {
  const counts = new Map();
  for (const { created_at } of c.prepare(`select created_at ${USER_MSGS}`).iterate()) {
    const k = dayKey(new Date(created_at));
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  return counts;
});

export function heatmapCss(counts = readCounts(), today = new Date()) {
  const images = [], positions = [];
  const { weeks, total } = grid(counts, today);
  weeks.forEach((week, w) => week.forEach((lvl, d) => {
    if (lvl < 0) return;
    images.push(`linear-gradient(var(--t3mod-h${lvl}) 0 0)`);
    positions.push(`${w * STEP}px ${d * STEP}px`);
  }));
  const caption = `${total} prompts in the last year`;
  return `
/* --- 53-week heatmap on the new-thread page: prompts per day, kept live by \`npm run watch\` --- */
[data-chat-composer-stack]:has([class~="group/draft-hero"]) {
  --t3mod-h0: color-mix(in oklab, var(--muted-foreground) 14%, transparent);
  --t3mod-h1: color-mix(in oklab, var(--info-foreground) 35%, transparent);
  --t3mod-h2: color-mix(in oklab, var(--info-foreground) 60%, transparent);
  --t3mod-h3: color-mix(in oklab, var(--info-foreground) 85%, transparent);
  --t3mod-h4: color-mix(in oklab, var(--info-foreground), white 25%);
}
[data-chat-composer-stack]:has([class~="group/draft-hero"])::after {
  content: ${JSON.stringify(caption)};
  position: absolute;
  top: calc(100% + 28px);
  left: 50%;
  translate: -50% 0;
  width: ${WEEKS * STEP - GAP}px;
  padding-top: ${7 * STEP - GAP + 8}px;
  font-size: 11px;
  color: var(--muted-foreground);
  text-align: right;
  pointer-events: none;
  background-image: ${images.join(',')};
  background-position: ${positions.join(',')};
  background-size: ${CELL}px ${CELL}px;
  background-repeat: no-repeat;
}
@media (max-width: 700px), (max-height: 640px) {
  [data-chat-composer-stack]:has([class~="group/draft-hero"])::after { display: none; }
}
`;
}

if (import.meta.main) {
  // Self-check: busiest day is level 4, empty day 0, future days skipped, 53 weeks.
  const today = new Date(2026, 10, 30); // a Monday
  const { weeks: g, total } = grid(new Map([['2026-11-30', 9], ['2026-11-29', 1], ['2026-11-28', 3], ['2026-11-27', 5]]), today);
  console.assert(g.length === 53 && g[52][1] === 4 && g[52][0] === 1 && g[52][2] === -1 && g[0][0] === 0 && total === 18, 'grid', g[52], total);
  console.log(heatmapCss().length, 'chars of heatmap CSS');
}
