// A card in memory with the browser's file API, and faults on demand: { fail: path => error | undefined, corrupt: path => bool }.
/* a file as the browser gives it, plus now(): its bytes at once, which a worker gets from FileReaderSync */
const part = (b, lastModified) => ({ size: b.length, lastModified, slice: (x, y) => part(b.subarray(x, y), lastModified), arrayBuffer: async () => b.slice().buffer, now: () => b.slice() });
const err = n => Object.assign(new Error(n), { name: n });
export function fakeCard(files, hooks = {}) {
  const tree = new Map(), log = [], times = new WeakMap(); let clock = 1e12;
  const put = (path, b) => { const p = path.split('/'), n = p.pop(); let d = tree; for (const x of p) { if (!d.has(x)) d.set(x, new Map()); d = d.get(x); } d.set(n, b); };
  for (const [p, b] of Object.entries(files)) put(p, typeof b === 'string' ? new TextEncoder().encode(b) : new Uint8Array(b));
  const gone = () => { if (hooks.unplugged) throw err('NotFoundError'); };
  const dir = (m, path, name) => ({
    kind: 'directory', name,
    async *entries() { gone(); for (const [n, v] of m) yield [n, v instanceof Map ? dir(v, path + n + '/', n) : { kind: 'file', name: n }]; },
    async getDirectoryHandle(n, o = {}) { gone(); if (!m.has(n)) { if (!o.create) throw err('NotFoundError'); m.set(n, new Map()); } if (!(m.get(n) instanceof Map)) throw err('TypeMismatchError'); return dir(m.get(n), path + n + '/', n); },
    async getFileHandle(n, o = {}) {
      gone(); if (!m.has(n)) { if (!o.create) throw err('NotFoundError'); m.set(n, new Uint8Array()); }
      return { kind: 'file', name: n, async getFile() { gone(); const b = m.get(n); return part(b, times.get(b) ?? 1e12); },
        async createWritable() { gone(); let b; const parts = []; return { async write(x) { gone(); const e = hooks.fail?.(path + n, log); if (e) throw err(e); parts.push(new Uint8Array(x)); }, async close() { gone(); b = new Uint8Array(Buffer.concat(parts)); if (hooks.corrupt?.(path + n, log)) { b = b.slice(); b[0] ^= 1; } m.set(n, b); times.set(b, clock += 1000); log.push(path + n); }, async abort() {} }; } };
    },
    async removeEntry(n) { gone(); if (!m.delete(n)) throw err('NotFoundError'); },
  });
  const all = (m = tree, p = '') => [...m].flatMap(([n, v]) => v instanceof Map ? all(v, p + n + '/') : [[p + n, v]]);
  return { handle: dir(tree, '', 'POCKET'), hooks, log, snapshot: () => Object.fromEntries(all().map(([p, b]) => [p, Buffer.from(b).toString('base64')])), get: p => all().find(([n]) => n === p)?.[1], put };
}
/* the browser's own storage, which the copies of the saved data go to */
export function fakeMemory() { const m = fakeCard({}); Object.defineProperty(globalThis.navigator, 'storage', { value: { getDirectory: async () => m.handle }, configurable: true }); return m; }
