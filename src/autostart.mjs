// Starts src/watch.mjs hidden at Windows login, via a script in your Startup folder.
// Usage: node src/autostart.mjs <base-theme-id>     install (or update)
//        node src/autostart.mjs --remove            uninstall
import { writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const FILE = join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 't3-mod-watch.vbs');
const arg = process.argv[2];
if (!arg) { console.error('Usage: node src/autostart.mjs <base-theme-id> | --remove'); process.exit(1); }

if (arg === '--remove') {
  rmSync(FILE, { force: true });
  console.log(`Removed ${FILE}. A watcher that is already running stops at your next sign-out.`);
} else {
  const cmd = `"${process.execPath}" "${join(import.meta.dirname, 'watch.mjs')}" ${arg}`;
  // VBScript doubles quotes inside strings; window style 0 = hidden.
  writeFileSync(FILE, `CreateObject("WScript.Shell").Run "${cmd.replaceAll('"', '""')}", 0, False\r\n`);
  console.log(`Wrote ${FILE}. The watcher starts hidden at your next login.`);
}
