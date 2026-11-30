// Dev browser: opens T3's web UI (served by the running T3 server) in a separate Chrome with a debug port,
// so the mod can be previewed and checked without touching the desktop app.
// The first run needs pairing: open it with --headed and paste a pairing token from T3's settings.
// Usage: node src/dev.mjs [--headed]   → prints the debug port
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { findPort } from './cdp.mjs';

const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
export const T3_URL = process.env.T3_URL || 'http://127.0.0.1:3773/';
// Persistent profile so the T3 pairing survives between runs (gitignored).
const PROFILE = join(import.meta.dirname, '..', '.dev-profile');

export async function openDevBrowser({ headed = false } = {}) {
  const running = await findPort(PROFILE);
  if (running) return running;
  mkdirSync(PROFILE, { recursive: true });
  rmSync(join(PROFILE, 'DevToolsActivePort'), { force: true }); // a stale file from a killed run would point at a dead port
  const args = [`--user-data-dir=${PROFILE}`, '--remote-debugging-port=0', '--no-first-run', '--window-size=1400,900', T3_URL];
  if (!headed) args.unshift('--headless=new');
  spawn(CHROME, args, { detached: true, stdio: 'ignore' }).unref();
  for (let i = 0; i < 150; i++) {
    const port = await findPort(PROFILE);
    if (port) return port;
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error('Chrome did not open a debug port');
}

if (import.meta.main) console.log(await openDevBrowser({ headed: process.argv.includes('--headed') }));
