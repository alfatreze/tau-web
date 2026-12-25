// A small file system in memory for the library engine. The card and the visitor's songs are only read, piece by piece; everything the engine writes stays here until the visitor agrees.
const fold = n => n.normalize('NFC').toLowerCase();                       // the card does not tell "Album" from "album"
const CHUNK = 1 << 18, PART = 1 << 20;
export class Fail extends Error { constructor(code) { super('E' + code); this.code = code; } }
export const E = { BADF: 8, EXIST: 20, INVAL: 28, IO: 29, ISDIR: 31, NOENT: 44, NOSYS: 52, NOTDIR: 54, NOTEMPTY: 55 };

/* A file that already exists. slice(from, to) gives its bytes at once (FileReaderSync in the browser). blob: what a write to the card can copy from. */
export class Source {
  constructor(size, mtime, slice, blob = null) { this.size = size; this.mtime = mtime; this.slice = slice; this.blob = blob; this.at = -1; this.kept = null; }
  read(off, len) {
    len = Math.min(len, this.size - off); if (len <= 0) return new Uint8Array(0);
    if (len >= CHUNK) return this.slice(off, off + len);
    if (!this.kept || off < this.at || off + len > this.at + this.kept.length) { this.at = off; this.kept = this.slice(off, Math.min(this.size, off + CHUNK)); }
    return this.kept.subarray(off - this.at, off - this.at + len);
  }
}
/* A file the engine made */
export class Made {
  constructor(mtime = Date.now()) { this.size = 0; this.mtime = mtime; this.parts = []; }
  read(off, len) {
    len = Math.max(0, Math.min(len, this.size - off)); const out = new Uint8Array(len);
    for (let n = 0; n < len;) { const p = (off + n) / PART | 0, o = (off + n) % PART, k = Math.min(len - n, PART - o); out.set(this.parts[p].subarray(o, o + k), n); n += k; }
    return out;
  }
  write(off, b) {
    this.cut(Math.max(this.size, off + b.length));
    for (let n = 0; n < b.length;) { const p = (off + n) / PART | 0, o = (off + n) % PART, k = Math.min(b.length - n, PART - o); this.parts[p].set(b.subarray(n, n + k), o); n += k; }
    this.mtime = Date.now();
  }
  cut(size) { while (this.parts.length * PART < size) this.parts.push(new Uint8Array(PART)); this.parts.length = Math.ceil(size / PART); if (size < this.size && size % PART) this.parts.at(-1).fill(0, size % PART); this.size = size; }
  bytes() { return this.read(0, this.size); }
  static of(b) { const m = new Made(); m.write(0, b); return m; }
}
let inode = 1;
class Dir { constructor() { this.kids = new Map(); this.ino = inode++; } get(n) { return this.kids.get(fold(n)); } }
/* kids: folded name -> { name, node: Dir | Source | Made } */
export class Files {
  constructor() { this.root = new Dir(); }
  static parts(path) { const out = []; for (const p of path.split('/')) { if (!p || p === '.') continue; if (p === '..') out.pop(); else out.push(p); } return out; }
  find(path) { let d = this.root; for (const p of Files.parts(path)) { if (!(d instanceof Dir)) throw new Fail(E.NOTDIR); const k = d.get(p); if (!k) return null; d = k.node; } return d; }
  above(path) { const p = Files.parts(path), name = p.pop(); if (!name) throw new Fail(E.INVAL); const d = this.find(p.join('/')); if (!d) throw new Fail(E.NOENT); if (!(d instanceof Dir)) throw new Fail(E.NOTDIR); return [d, name]; }
  put(path, node) { const p = Files.parts(path), name = p.pop(); let d = this.root; for (const x of p) { let k = d.get(x); if (!k) d.kids.set(fold(x), k = { name: x, node: new Dir() }); d = k.node; } d.kids.set(fold(name), { name, node }); }
  dir(path) { let d = this.root; for (const x of Files.parts(path)) { let k = d.get(x); if (!k) d.kids.set(fold(x), k = { name: x, node: new Dir() }); d = k.node; } return d; }
  mkdir(path) { const [d, n] = this.above(path); if (d.get(n)) throw new Fail(E.EXIST); d.kids.set(fold(n), { name: n, node: new Dir() }); }
  unlink(path, folder) { const [d, n] = this.above(path), k = d.get(n); if (!k) throw new Fail(E.NOENT); const is = k.node instanceof Dir; if (is !== folder) throw new Fail(is ? E.ISDIR : E.NOTDIR); if (is && k.node.kids.size) throw new Fail(E.NOTEMPTY); d.kids.delete(fold(n)); }
  rename(from, to) {
    const [a, n] = this.above(from), [b, m] = this.above(to), k = a.get(n), old = b.get(m); if (!k) throw new Fail(E.NOENT);
    if (old && old !== k) { if (old.node instanceof Dir) { if (!(k.node instanceof Dir)) throw new Fail(E.ISDIR); if (old.node.kids.size) throw new Fail(E.NOTEMPTY); } else if (k.node instanceof Dir) throw new Fail(E.NOTDIR); }
    a.kids.delete(fold(n)); b.kids.set(fold(m), { name: m, node: k.node });
  }
  link(from, to) { const node = this.find(from), [d, n] = this.above(to); if (!node) throw new Fail(E.NOENT); if (node instanceof Dir) throw new Fail(E.ISDIR); if (d.get(n)) throw new Fail(E.EXIST); d.kids.set(fold(n), { name: n, node }); }
  /* every file below path: [relative path, node] */
  all(path = '') { const out = [], go = (d, p) => { for (const { name, node } of d.kids.values()) node instanceof Dir ? go(node, p + name + '/') : out.push([p + name, node]); }, d = this.find(path); if (d instanceof Dir) go(d, ''); return out; }
  isDir(n) { return n instanceof Dir; }
}
const equal = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
/* What the engine changed below path since `before` (a list from all()).
   write: [{ path, node, old }] old = the file that is there now; from = the card file these bytes come from, when it only got a new name. remove: [path] */
export function changes(files, path, before) {
  const was = new Map(before.map(([p, n]) => [fold(p), { path: p, node: n }])), whose = new Map(before.map(([p, n]) => [n, p])), write = [], still = new Set();
  for (const [p, node] of files.all(path)) {
    const o = was.get(fold(p)); still.add(fold(p));
    if (o && (o.node === node || (o.node.size === node.size && node instanceof Made && node.size <= 1 << 26 && equal(o.node.read(0, node.size), node.bytes())))) continue;
    write.push({ path: o ? o.path : p, node, old: o?.node ?? null, from: whose.get(node) ?? null });
  }
  return { write, remove: before.filter(([p]) => !still.has(fold(p))).map(([p]) => p) };
}
