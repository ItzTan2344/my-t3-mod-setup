// 53-week activity heatmap (prompts you sent per day), baked into the theme CSS at build time.
// CSS can't read data, so each build is a snapshot; src/watch.mjs rebuilds on new prompts to keep it live.
import { DatabaseSync } from 'node:sqlite';
import { homedir } from 'node:os';
import { join } from 'node:path';

const DB = join(homedir(), '.t3', 'userdata', 'statev2.sqlite');
const WEEKS = 53, CELL = 9, GAP = 2, STEP = CELL + GAP;
const GUTTER = 28, TOP = 15, GRID_W = WEEKS * STEP - GAP, GRID_H = 7 * STEP - GAP; // left weekday labels, month row
const W = GUTTER + GRID_W, H = TOP + GRID_H + 20; // + legend row
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayKey = d => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; // local time

// counts: Map dayKey -> n. Returns { weeks: 53 columns (Sunday first) of 7 levels 0-4, -1 = future day; total;
// months: [{ col, label }] at the first week starting in each month, dropped when it would crowd the next one (like GitHub) }.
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
  const months = [];
  for (let w = 0; w < WEEKS; w++) {
    const m = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7).getMonth();
    if (w === 0 || m !== months.at(-1).m) months.push({ col: w, label: MONTHS[m], m });
  }
  return { weeks, total, months: months.filter((x, i) => !months[i + 1] || months[i + 1].col - x.col >= 3).map(({ col, label }) => ({ col, label })) };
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

// Readable data URI: only % and # need escaping (single quotes inside, double quotes around).
const svgUrl = s => `url("data:image/svg+xml,${s.replaceAll('%', '%25').replaceAll('#', '%23')}")`;

export function heatmapCss(counts = readCounts(), today = new Date()) {
  const { weeks, total, months } = grid(counts, today);
  const cells = [];
  weeks.forEach((week, w) => week.forEach((lvl, d) => { if (lvl >= 0) cells.push([lvl, GUTTER + w * STEP, TOP + d * STEP]); }));
  // Legend: Less [0..4] More, bottom right.
  const legendY = TOP + GRID_H + 8, moreW = 26, swatchX = W - moreW - 5 * STEP;
  for (let l = 0; l < 5; l++) cells.push([l, swatchX + l * STEP, legendY]);

  // All text in one SVG, used as a mask over the theme's muted text colour.
  const text = (x, y, t, anchor = 'start') => `<text x='${x}' y='${y}' text-anchor='${anchor}'>${t}</text>`;
  const labels = [
    ...months.map(m => text(GUTTER + m.col * STEP, 10, m.label)),
    ...[[1, 'Mon'], [3, 'Wed'], [5, 'Fri']].map(([d, t]) => text(0, TOP + d * STEP + 8, t)),
    text(GUTTER, H - 3, `${total} prompts in the last year`),
    text(swatchX - 4, legendY + 8, 'Less', 'end'),
    text(W - moreW + 2, legendY + 8, 'More'),
  ];
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${W}' height='${H}' font-family='Segoe UI, system-ui, sans-serif' font-size='10' fill='white'>${labels.join('')}</svg>`;

  const S = '[data-chat-composer-stack]:has(h1)';
  return `
/* --- 53-week heatmap on the new-thread page: prompts per day, kept live by \`npm run watch\`.
   ::after draws the cells, ::before the labels (an SVG mask over the muted text colour). --- */
${S} {
  --t3mod-h0: color-mix(in oklab, var(--muted-foreground) 14%, transparent);
  --t3mod-h1: color-mix(in oklab, var(--ring, var(--primary, currentColor)) 35%, transparent);
  --t3mod-h2: color-mix(in oklab, var(--ring, var(--primary, currentColor)) 60%, transparent);
  --t3mod-h3: color-mix(in oklab, var(--ring, var(--primary, currentColor)) 85%, transparent);
  --t3mod-h4: color-mix(in oklab, var(--ring, var(--primary, currentColor)), var(--foreground) 25%);
}
${S}::before, ${S}::after {
  content: "";
  position: absolute;
  top: calc(100% + 24px);
  left: 50%;
  translate: -50% 0;
  width: ${W}px;
  height: ${H}px;
  pointer-events: none;
}
${S}::before {
  background: var(--muted-foreground);
  mask: ${svgUrl(svg)};
}
${S}::after {
  background-image: ${cells.map(([l]) => `linear-gradient(var(--t3mod-h${l}) 0 0)`).join(',')};
  background-position: ${cells.map(([, x, y]) => `${x}px ${y}px`).join(',')};
  background-size: ${CELL}px ${CELL}px;
  background-repeat: no-repeat;
}
@media (max-width: 700px), (max-height: 640px) {
  ${S}::before, ${S}::after { display: none; }
}
`;
}

if (import.meta.main) {
  // Self-check: busiest day is level 4, empty day 0, future days skipped, 53 weeks.
  const today = new Date(2026, 10, 30); // a Monday
  const { weeks: g, total, months } = grid(new Map([['2026-11-30', 9], ['2026-11-29', 1], ['2026-11-28', 3], ['2026-11-27', 5]]), today);
  console.assert(g.length === 53 && g[52][1] === 4 && g[52][0] === 1 && g[52][2] === -1 && g[0][0] === 0 && total === 18, 'grid', g[52], total);
  // Col 0 is Nov 30 2025: that lone Nov label crowds Dec (col 1) and is dropped. Nov 1 2026 starts col 48.
  console.assert(months.at(-1).col === 48 && months.at(-1).label === 'Nov' && months[0].label === 'Dec' && months[0].col === 1 && months.length === 12, 'months', months);
  console.log(heatmapCss().length, 'chars of heatmap CSS');
}
