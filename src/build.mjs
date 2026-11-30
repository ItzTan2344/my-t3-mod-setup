// Merges src/mod.css (plus the heatmap) into an installed T3 theme and publishes it as "<base>-mod" in T3's themes folder.
// Usage: node src/build.mjs <base-theme-id>      e.g. node src/build.mjs astral-reverie
// Then pick "<Name> + mod" in T3's appearance settings (or ask Claude to switch to it).
// T3 reloads theme files when they change, so a rebuild shows up without restarting T3.
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { heatmapCss } from './heatmap.mjs';

export const THEMES_DIR = join(homedir(), '.t3', 'userdata', 'themes');
const MAX_CSS = 100_000; // T3's limit for a theme's css field
const BLOCK = /\/\* ===== t3-mod =====[\s\S]*?\/\* ===== \/t3-mod ===== \*\/\s*/g;
const END = '/* ===== /t3-mod ===== */';

export function build(base, counts) {
  const theme = JSON.parse(readFileSync(join(THEMES_DIR, `${base}.json`), 'utf8'));
  const mod = readFileSync(join(import.meta.dirname, 'mod.css'), 'utf8').replace(END, `${heatmapCss(counts).trim()}\n${END}`);
  const css = `${(theme.css || '').replace(BLOCK, '').trimEnd()}\n\n${mod}`;
  if (css.length > MAX_CSS) throw new Error(`Merged CSS is ${css.length} chars, over T3's ${MAX_CSS} limit.`);
  const id = `${base.replace(/-mod$/, '')}-mod`;
  const out = join(THEMES_DIR, `${id}.json`);
  writeFileSync(out, JSON.stringify({ ...theme, name: `${theme.name.replace(/ \+ mod$/, '')} + mod`, css }, null, 2));
  return { out, id, length: css.length };
}

if (import.meta.main) {
  const base = process.argv[2];
  if (!base) { console.error('Usage: node src/build.mjs <base-theme-id>'); process.exit(1); }
  try {
    const { out, id, length } = build(base);
    console.log(`Wrote ${out} (${length} chars of CSS). Theme id: ${id}`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
