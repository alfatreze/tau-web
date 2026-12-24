// A card in memory with the browser's file API, and faults on demand: { fail: path => error | undefined, corrupt: path => bool }.
const err = n => Object.assign(new Error(n), { name: n });
export function fakeCard(files, hooks = {}) {
  const tree = new Map(), log = [];
  const put = (path, b) => { const p = path.split('/'), n = p.pop(); let d = tree; for (const x of p) { if (!d.has(x)) d.set(x, new Map()); d = d.get(x); } d.set(n, b); };
  for (const [p, b] of Object.entries(files)) put(p, typeof b === 'string' ? new TextEncoder().encode(b) : new Uint8Array(b));
  const gone = () => { if (hooks.unplugged) throw err('NotFoundError'); };
  const dir = (m, path, name) => ({
    kind: 'directory', name,
    async *entries() { gone(); for (const [n, v] of m) yield [n, v instanceof Map ? dir(v, path + n + '/', n) : { kind: 'file', name: n }]; },
    async getDirectoryHandle(n, o = {}) { gone(); if (!m.has(n)) { if (!o.create) throw err('NotFoundError'); m.set(n, new Map()); } if (!(m.get(n) instanceof Map)) throw err('TypeMismatchError'); return dir(m.get(n), path + n + '/', n); },
    async getFileHandle(n, o = {}) {
      gone(); if (!m.has(n)) { if (!o.create) throw err('NotFoundError'); m.set(n, new Uint8Array()); }
      return { kind: 'file', name: n, async getFile() { gone(); const b = m.get(n); return { size: b.length, arrayBuffer: async () => b.slice().buffer }; },
        async createWritable() { gone(); let b; return { async write(x) { gone(); const e = hooks.fail?.(path + n, log); if (e) throw err(e); b = new Uint8Array(x); }, async close() { gone(); if (hooks.corrupt?.(path + n, log)) { b = b.slice(); b[0] ^= 1; } m.set(n, b); log.push(path + n); }, async abort() {} }; } };
    },
    async removeEntry(n) { gone(); if (!m.delete(n)) throw err('NotFoundError'); },
  });
  const all = (m = tree, p = '') => [...m].flatMap(([n, v]) => v instanceof Map ? all(v, p + n + '/') : [[p + n, v]]);
  return { handle: dir(tree, '', 'POCKET'), hooks, log, snapshot: () => Object.fromEntries(all().map(([p, b]) => [p, Buffer.from(b).toString('base64')])), get: p => all().find(([n]) => n === p)?.[1], put };
}
