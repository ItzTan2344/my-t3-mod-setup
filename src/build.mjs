// Merges src/mod.css into an installed T3 theme and publishes it as "<base>-mod" in T3's themes folder.
// Usage: node src/build.mjs <base-theme-id>      e.g. node src/build.mjs astral-reverie
// Then pick "<Name> + mod" in T3's appearance settings (or ask Claude to switch to it).
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const THEMES_DIR = join(homedir(), '.t3', 'userdata', 'themes');
const MAX_CSS = 100_000; // T3's limit for a theme's css field
const BLOCK = /\/\* ===== t3-mod =====[\s\S]*?\/\* ===== \/t3-mod ===== \*\/\s*/g;

const base = process.argv[2];
if (!base) { console.error('Usage: node src/build.mjs <base-theme-id>'); process.exit(1); }

const theme = JSON.parse(readFileSync(join(THEMES_DIR, `${base}.json`), 'utf8'));
const mod = readFileSync(join(import.meta.dirname, 'mod.css'), 'utf8');
const css = `${(theme.css || '').replace(BLOCK, '').trimEnd()}\n\n${mod}`;
if (css.length > MAX_CSS) { console.error(`Merged CSS is ${css.length} chars, over T3's ${MAX_CSS} limit.`); process.exit(1); }

const id = `${base.replace(/-mod$/, '')}-mod`;
const out = join(THEMES_DIR, `${id}.json`);
writeFileSync(out, JSON.stringify({ ...theme, name: `${theme.name.replace(/ \+ mod$/, '')} + mod`, css }, null, 2));
console.log(`Wrote ${out} (${css.length} chars of CSS). Theme id: ${id}`);
