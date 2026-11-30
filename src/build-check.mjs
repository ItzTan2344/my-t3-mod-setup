import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { syncBuiltinESMExports } from 'node:module';

const home = fs.mkdtempSync(join(tmpdir(), 't3-mod-check-'));
const previousHome = process.env.USERPROFILE;
const previousUnixHome = process.env.HOME;
process.env.USERPROFILE = process.env.HOME = home;
const { build, exportTheme, sources, THEMES_DIR } = await import('./build.mjs');
const { heatmapCss } = await import('./heatmap.mjs');
try {
  fs.mkdirSync(THEMES_DIR, { recursive: true });
  const path = join(THEMES_DIR, 'example.json');
  const read = () => JSON.parse(fs.readFileSync(path));
  fs.writeFileSync(path, '{"name":"Example","css":"body { margin: 0 }"}');
  build('example', null);
  assert.match(read().css, /--t3mod-active/);
  const map = heatmapCss(new Map()).trim();
  build('example', map);
  const styled = read();
  build('example', null);
  assert.deepEqual(read(), styled);
  const exported = join(home, 'share.json');
  exportTheme('example', exported);
  const clean = JSON.parse(fs.readFileSync(exported));
  assert.ok(!clean.css.includes('prompts in the last year'));
  assert.ok(!clean.css.includes('--t3mod-h0'));
  assert.match(clean.css, /--t3mod-active/);
  assert.deepEqual(read(), styled);
  assert.throws(() => exportTheme('example', exported), /EEXIST/);
  const rename = fs.renameSync;
  fs.renameSync = (from, to) => {
    rename(from, to);
    if (from === path) fs.writeFileSync(path, '{"name":"Editor save"}', { flag: 'wx' });
  };
  syncBuiltinESMExports();
  try { assert.throws(() => build('example', ''), /conflict/); }
  finally { fs.renameSync = rename; syncBuiltinESMExports(); }
  assert.equal(read().name, 'Editor save');
  assert.deepEqual(sources(), ['example']);
  console.log('Theme build and concurrent-save checks passed.');
} finally {
  if (previousHome === undefined) delete process.env.USERPROFILE;
  else process.env.USERPROFILE = previousHome;
  if (previousUnixHome === undefined) delete process.env.HOME;
  else process.env.HOME = previousUnixHome;
  fs.rmSync(home, { recursive: true, force: true });
}
