// Update check: confirms every hook src/mod.css relies on still exists in the installed T3.
// Run it while some thread is working (e.g. from a Claude session in T3) so the live-state hooks can be verified.
// Usage: node src/check.mjs
import { connect, evaluate, listTargets, isT3Page, version } from './cdp.mjs';
import { openDevBrowser, T3_URL } from './dev.mjs';
import { appVersion } from './t3.mjs';

// Bump after re-verifying mod.css against a new T3 build.
const TESTED_T3_VERSION = '0.1.13+bc0f04da94f6';

// Every selector mod.css uses. `live: true` ones only exist while a thread is working; `draft: true` ones only on the new-thread page.
const HOOKS = [
  { name: 'assistant text', sel: '.chat-markdown', feature: 'compact layout' },
  { name: 'user bubble', sel: '[data-user-message-bubble]', feature: 'compact layout' },
  { name: 'message row', sel: '[data-timeline-row-kind="message"]', feature: 'compact layout' },
  { name: 'composer card', sel: '[data-slot="composer-host"]', feature: 'composer beam' },
  { name: 'stop button in composer', sel: '[data-slot="composer-host"] button[aria-label="Stop generation"]', feature: 'composer beam', live: true },
  { name: 'new-thread headline', sel: '[data-chat-composer-stack] h1', feature: 'heatmap', draft: true },
  { name: 'sidebar row card', sel: '[data-testid="sidebar-row-card"]', feature: 'sidebar beam' },
  { name: 'working row label', sel: '[data-testid="sidebar-row-card"][aria-label*=", Working, "]', feature: 'sidebar beam', live: true },
];
// Status words mod.css matches in sidebar labels, looked up in T3's UI code since they can't all be produced on demand.
const STRINGS = ['`Setting up`', 'thread status: working on a goal', 'thread status: needs approval'];

const results = [];
const add = (ok, what, note = '') => results.push({ ok, what, note });

let installed = 'unknown';
try { installed = appVersion(); } catch {}
add(installed === TESTED_T3_VERSION, `T3 version ${installed}`, installed === TESTED_T3_VERSION ? '' : `mod last verified on ${TESTED_T3_VERSION}`);

const port = await openDevBrowser();
const page = (await listTargets(port)).find(isT3Page);
const c = await connect(page.webSocketDebuggerUrl);
try {
  await evaluate(c, `location.href = ${JSON.stringify(T3_URL)}`); // origin is empty until the first page loads
  await new Promise(r => setTimeout(r, 4000));
  const paired = await evaluate(c, '!location.pathname.startsWith("/pair")');
  if (!paired) throw new Error('Dev browser is not paired. Run `node src/dev.mjs --headed` and pair it with a token from T3 settings.');

  // "/" opens the new-thread page; check its hooks before leaving it.
  for (const h of HOOKS.filter(h => h.draft)) {
    const found = await evaluate(c, `!!document.querySelector(${JSON.stringify(h.sel)})`);
    add(found, h.name, found ? '' : `${h.feature} will not show`);
  }

  // Open a working thread if there is one, otherwise any thread.
  const live = await evaluate(c, `(async () => {
    const row = document.querySelector('[data-testid="sidebar-row-card"][aria-label*=", Working, "]') || document.querySelector('[data-testid="sidebar-row-card"]');
    row?.click();
    await new Promise(r => setTimeout(r, 4000));
    return !!document.querySelector('[data-testid="sidebar-row-card"][aria-label*=", Working, "]');
  })()`);

  for (const h of HOOKS.filter(h => !h.draft)) {
    const found = await evaluate(c, `!!document.querySelector(${JSON.stringify(h.sel)})`);
    if (h.live && !live) add(null, h.name, 'no working thread, could not verify');
    else add(found, h.name, found ? '' : `${h.feature} will not show`);
  }

  const theme = await evaluate(c, 'document.documentElement.dataset.themeId || ""');
  const active = await evaluate(c, 'getComputedStyle(document.documentElement).getPropertyValue("--t3mod-active").trim() === "1"');
  add(active, `active theme "${theme}"`, active ? '' : 'mod stylesheet missing');

  const missing = await evaluate(c, `(async () => {
    const urls = performance.getEntriesByType('resource').map(e => e.name).filter(n => n.endsWith('.js'));
    const code = (await Promise.all(urls.map(u => fetch(u).then(r => r.text()).catch(() => '')))).join('\\n');
    return ${JSON.stringify(STRINGS)}.filter(s => !code.includes(s));
  })()`);
  add(missing.length === 0, 'sidebar status words', missing.length ? `not found: ${missing.join(', ')}` : '');
} finally {
  c.close();
  // Close the headless browser again.
  const v = await version(port);
  if (v?.webSocketDebuggerUrl) { const b = await connect(v.webSocketDebuggerUrl); b.send('Browser.close').catch(() => {}); }
}

for (const r of results) console.log(`${r.ok === null ? '⚠️ ' : r.ok ? '✅' : '❌'} ${r.what}${r.note ? `  (${r.note})` : ''}`);
process.exit(results.some(r => r.ok === false) ? 1 : 0);
