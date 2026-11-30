// Reading the installed T3 Code version.
import { openSync, readSync, closeSync } from 'node:fs';
import { join } from 'node:path';

export const INSTALL_DIR = join(process.env.LOCALAPPDATA || '', 'Programs', 't3code');

// Read package.json out of resources/app.asar (asar = 16-byte header + JSON index + file data).
export function appVersion(dir = INSTALL_DIR) {
  const fd = openSync(join(dir, 'resources', 'app.asar'), 'r');
  try {
    const head = Buffer.alloc(16);
    readSync(fd, head, 0, 16, 0);
    const index = Buffer.alloc(head.readUInt32LE(12));
    readSync(fd, index, 0, index.length, 16);
    const entry = JSON.parse(index).files['package.json'];
    const data = Buffer.alloc(entry.size);
    readSync(fd, data, 0, entry.size, 8 + head.readUInt32LE(4) + Number(entry.offset));
    const pkg = JSON.parse(data);
    return `${pkg.version}+${pkg.t3codeCommitHash || 'unknown'}`;
  } finally { closeSync(fd); }
}
