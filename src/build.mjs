// Integrates the mod into each installed theme under its existing name.
import { readdirSync, realpathSync, readFileSync, statSync, linkSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep, isAbsolute } from 'node:path';
import { heatmapCss, readCounts } from './heatmap.mjs';

export const THEMES_DIR = join(homedir(), '.t3', 'userdata', 'themes');
const MAX_CSS = 100_000; // T3's limit for a theme's css field
const BLOCK = /\/\* ===== t3-mod =====[\s\S]*?\/\* ===== \/t3-mod ===== \*\/\s*/g;
const HEATMAP = '/* --- 53-week heatmap';
const END = '/* ===== /t3-mod ===== */';

export function sources(base) {
  // Restore the source name if a previous process stopped between claim and publish.
  for (const file of readdirSync(THEMES_DIR)) {
    const match = /^(.+\.json)\.(\d+)\.[0-9a-f-]{36}\.tmp\.original$/.exec(file);
    if (!match) continue;
    try { process.kill(Number(match[2]), 0); continue; }
    catch (error) { if (error.code !== 'ESRCH') continue; }
    try { linkSync(join(THEMES_DIR, file), join(THEMES_DIR, match[1])); rmSync(join(THEMES_DIR, file)); }
    catch (error) { if (!['EEXIST', 'ENOENT'].includes(error.code)) throw error; }
  }
  return base ? [base] : readdirSync(THEMES_DIR, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.json'))
    .map(entry => entry.name.slice(0, -5)).sort();
}

export function themeStamp(id) {
  return [id, statSync(join(THEMES_DIR, id + '.json')).mtimeMs];
}

export function snapshot() {
  try { return heatmapCss(readCounts()).trim(); }
  catch (error) {
    console.error('Keeping the previous heatmap: ' + error.message);
    return null;
  }
}

export function build(base, heatmap = snapshot()) {
  if (heatmap instanceof Map) heatmap = heatmapCss(heatmap).trim();
  const out = join(THEMES_DIR, `${base}.json`);
  const previous = readFileSync(out, 'utf8');
  const theme = JSON.parse(previous);
  const oldBlock = theme.css?.match(BLOCK)?.[0] || '';
  const start = oldBlock.indexOf(HEATMAP);
  const previousMap = start < 0 ? '' : oldBlock.slice(start, oldBlock.indexOf(END)).trimEnd();
  const mod = readFileSync(join(import.meta.dirname, 'mod.css'), 'utf8').replace(END, `${heatmap ?? previousMap}\n${END}`);
  const css = `${(theme.css || '').replace(BLOCK, '').trimEnd()}\n\n${mod}`;
  if (css.length > MAX_CSS) throw new RangeError(`Merged CSS is ${css.length} chars, over T3's ${MAX_CSS} limit.`);
  if (css !== theme.css) {
    const tmp = out + '.' + process.pid + '.' + randomUUID() + '.tmp';
    const original = tmp + '.original';
    let displaced = false;
    try {
      writeFileSync(tmp, JSON.stringify({ ...theme, css }, null, 2), { flag: 'wx' });
      // Claim the source first. An exclusive link cannot replace an editor's intervening save.
      renameSync(out, original);
      displaced = true;
      if (readFileSync(original, 'utf8') !== previous) throw new Error('Theme changed during build. Retry.');
      linkSync(tmp, out);
    } catch (error) {
      if (displaced) {
        try { linkSync(original, out); }
        catch {
          const backup = original + '.conflict';
          renameSync(original, backup);
          throw new Error(`Theme write conflict. Original preserved at ${backup}`, { cause: error });
        }
        rmSync(original);
      }
      throw error;
    } finally { rmSync(tmp, { force: true }); }
    rmSync(original);
  }
  return { out, id: base, length: css.length };
}

export function exportTheme(id, destination) {
  if (!id || basename(id) !== id || !destination)
    throw new Error('Usage: npm run export -- <theme-id> <new-file.json>');
  const output = resolve(destination);
  const dir = relative(realpathSync(THEMES_DIR), realpathSync(dirname(output)));
  if (!dir || !(dir === '..' || dir.startsWith('..' + sep) || isAbsolute(dir)))
    throw new Error('Export outside the watched themes directory.');
  const theme = JSON.parse(readFileSync(join(THEMES_DIR, id + '.json'), 'utf8'));
  if (theme.css) theme.css = theme.css.replace(BLOCK, block => {
    const start = block.indexOf(HEATMAP);
    return start < 0 ? block : block.slice(0, start) + END + '\n';
  });
  writeFileSync(output, JSON.stringify(theme, null, 2), { flag: 'wx' });
  return output;
}

export function buildThemes(ids, heatmap = snapshot()) {
  const errors = [];
  for (const id of ids) {
    try { build(id, heatmap); }
    catch (error) { errors.push(id + ': ' + error.message); }
  }
  if (errors.length) throw new Error(errors.join('\n'));
}

if (import.meta.main) {
  try {
    const ids = sources(process.argv[2]);
    buildThemes(ids);
    console.log('Built mod themes for ' + ids.join(', '));
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
