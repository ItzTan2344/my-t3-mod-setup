// Minimal Chrome DevTools Protocol client (Node >= 24.2: global fetch + WebSocket, import.meta.main).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Chromium writes the chosen port to <profile>/DevToolsActivePort when launched with --remote-debugging-port=0.
// The file can be stale from a previous run, so confirm something actually answers on it.
export async function findPort(userDataDir) {
  let port;
  try { port = Number(readFileSync(join(userDataDir, 'DevToolsActivePort'), 'utf8').split('\n')[0]); } catch { return null; }
  return port && (await version(port)) ? port : null;
}

export async function version(port) {
  try { return await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { return null; }
}

export async function listTargets(port) {
  return (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
}

// T3's web UI as served by the local T3 server.
export const isT3Page = t => t.type === 'page' && /^http:\/\/(127\.0\.0\.1|localhost):/.test(t.url);

export function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const pending = new Map();
    const listeners = new Set();
    let seq = 0;
    const timer = setTimeout(() => { ws.close(); reject(new Error('CDP connect timeout')); }, 5000);
    ws.addEventListener('error', () => { clearTimeout(timer); reject(new Error('CDP connect failed')); });
    ws.addEventListener('close', () => {
      for (const p of pending.values()) p.reject(new Error('CDP closed'));
      pending.clear();
      for (const l of listeners) l({ method: '__closed' });
    });
    ws.addEventListener('message', e => {
      const msg = JSON.parse(e.data);
      const p = pending.get(msg.id);
      if (!p) return listeners.forEach(l => l(msg));
      pending.delete(msg.id);
      msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
    });
    ws.addEventListener('open', () => {
      clearTimeout(timer);
      resolve({
        send: (method, params = {}) => new Promise((res, rej) => {
          if (ws.readyState !== WebSocket.OPEN) return rej(new Error('CDP closed'));
          const id = ++seq;
          pending.set(id, { resolve: res, reject: rej });
          ws.send(JSON.stringify({ id, method, params }));
        }),
        on: l => listeners.add(l),
        close: () => ws.close(),
      });
    });
  });
}

// Evaluate an expression in a page and return its value (JSON-serialisable).
export async function evaluate(client, expression) {
  const r = await client.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
