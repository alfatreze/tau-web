// The library work on one card: read what is there, let the engine plan and make everything in memory, then write it to the card. Runs in a worker; the tests run it in Node.
import { Files, Source, Made, changes } from './files.js';
import { run } from './wasi.js';
import { CardError, explain } from '../card/card.js';
const MEDIA = 'Assets/tau/common/', SMALL = 1 << 24, STEP = 1 << 22;
const generated = p => /^tau-(library\.tdb|names\.(bin|json)|lyrics\.bin)$/.test(p.slice(MEDIA.length)) || p.startsWith('Saves/');
const junk = n => n === '.DS_Store' || n === 'Thumbs.db' || n === 'desktop.ini' || n.startsWith('._');
const split = p => { const i = p.lastIndexOf('/'); return [p.slice(0, i), p.slice(i + 1)]; };

/* what a name on the card may look like when it is read */
async function folder(root, path) { let d = root; for (const p of path.split('/').filter(Boolean)) { try { d = await d.getDirectoryHandle(p); } catch (e) { if (e.name === 'NotFoundError' || e.name === 'TypeMismatchError') return null; throw e; } } return d; }
/* Reads the names, sizes and dates below a folder into `files`. sync(blob) -> bytes at once. */
async function walk(dir, at, files, sync, seen) {
  files.dir(at); const jobs = [];
  for await (const [name, h] of dir.entries()) jobs.push([name, h]);
  for (let i = 0; i < jobs.length; i += 24) await Promise.all(jobs.slice(i, i + 24).map(async ([name, h]) => {
    if (h.kind === 'directory') return walk(h.getDirectoryHandle ? h : await dir.getDirectoryHandle(name), `${at}/${name}`, files, sync, seen);
    const f = await (h.getFile ? h : await dir.getFileHandle(name)).getFile(); files.put(`${at}/${name}`, new Source(f.size, f.lastModified ?? 0, (a, b) => sync(f.slice(a, b)), f)); seen(name);
  }));
}
// Of single files only these are named to the engine; it finds the lyrics and the cover beside a song itself, and refuses to be told twice.
const SONG = /\.(mp3|flac|wav|wave|aiff?|aifc|m4a|m4b|mp4|aac|ogg|oga|m3u|cue)$/i;
export class Job {
  /* card, memory: folder handles. memory = this browser's own folder for earlier copies (may be null). engine: the compiled module. say: progress messages */
  constructor({ card, memory, engine, sync, say = () => {} }) { Object.assign(this, { card, memory, engine, sync, say }); }
  async read() {
    const files = this.files = new Files(); let n = 0; const seen = () => { if (++n % 50 === 0) this.say({ step: 'reading', done: n }); }; for (const d of ['/card/Cores', '/card/Assets/tau', '/data', '/in']) files.dir(d);
    const cores = await folder(this.card, 'Cores'); if (!cores) throw new CardError('This does not look like a Pocket card.');
    for await (const [name, h] of cores.entries()) if (h.kind === 'directory' && /tau/i.test(name)) await walk(await cores.getDirectoryHandle(name), '/card/Cores/' + name, files, this.sync, seen);
    for (const p of ['Assets/tau', 'Saves/tau']) { const d = await folder(this.card, p); if (d) await walk(d, '/card/' + p, files, this.sync, seen); }
    if (this.memory) await walk(this.memory, '/data', files, this.sync, () => {});
    this.before = files.all('/card'); this.known = files.all('/data');
  }
  async ask(args) {
    let out; const err = await run(this.engine, ['library', ...args], this.files, ['/card', '/data', '/in'], l => { const m = JSON.parse(l); if (m.step) this.say(m); else out = m; });
    if (!out) throw new Error(err || 'The library engine gave no answer.'); if (out.error) throw new CardError(out.error); return out.result;
  }
  async look() { await this.read(); return this.ask(['look', '/card']); }
  /* songs: [{ path, file }] as chosen or dropped. -> what would change; nothing has been written */
  async plan(songs = [], even = false) {
    await this.read(); const tops = new Set(), loose = new Set();
    for (const { path, file } of songs) { if (path.split('/').some(p => junk(p) || p === '..')) continue; tops.add(path.split('/')[0]); if (!path.includes('/')) loose.add(path); this.files.put('/in/' + path, new Source(file.size, file.lastModified ?? 0, (a, b) => this.sync(file.slice(a, b)), file)); }
    const report = await this.ask(['update', '/card', '/data', ...(even ? ['--even'] : []), ...[...tops].filter(t => !loose.has(t) || SONG.test(t)).map(t => '/in/' + t)]);
    const c = this.todo = changes(this.files, '/card', this.before); c.write.sort((a, b) => rank(a) - rank(b) || (a.path < b.path ? -1 : 1));
    return { report, write: c.write.map(w => ({ path: w.path, size: w.node.size, isNew: !w.old, from: w.from })), remove: c.remove, bytes: c.write.reduce((n, w) => n + w.node.size, 0) };
  }
  async file(path, create) { const [d, n] = split(path); let dir = this.card; for (const p of d.split('/').filter(Boolean)) dir = await dir.getDirectoryHandle(p, { create }); return [dir, n]; }
  async now(path) { try { const [d, n] = await this.file(path, false); return await (await d.getFileHandle(n)).getFile(); } catch (e) { if (e.name === 'NotFoundError' || e.name === 'TypeMismatchError') return null; throw e; } }
  async same(path, node) { const f = await this.now(path); return !!f && f.size === node.size && (f.lastModified ?? 0) === node.mtime; }
  async bytes(node, a, b) { return node.blob?.arrayBuffer ? new Uint8Array(await node.blob.slice(a, b).arrayBuffer()) : node.read(a, b - a); }
  async store(root, path, node, moved = () => {}) {
    let dir = root; const [d, n] = split(path); for (const p of d.split('/').filter(Boolean)) dir = await dir.getDirectoryHandle(p, { create: true });
    const w = await (await dir.getFileHandle(n, { create: true })).createWritable();
    try { for (let o = 0; o < node.size; o += STEP) { await w.write(await this.bytes(node, o, Math.min(node.size, o + STEP))); moved(Math.min(STEP, node.size - o)); } await w.close(); } catch (e) { await w.abort?.().catch(() => {}); throw e; }
    const back = await (await dir.getFileHandle(n)).getFile(); let ok = back.size === node.size;
    for (let o = 0; ok && o < node.size; o += STEP) { const a = await this.bytes(node, o, Math.min(node.size, o + STEP)), b = new Uint8Array(await back.slice(o, o + STEP).arrayBuffer()); ok = a.length === b.length && a.every((x, i) => x === b[i]); }
    if (!ok) throw new CardError(`What was read back from the card is not what was written (${n}).`); await dir.removeEntry('._' + n).catch(() => {});
  }
  async drop(path) { const [d, n] = await this.file(path, false); await d.removeEntry(n); }
  /* folders that are empty now, from the inside out */
  async tidy(paths) { for (const p of [...new Set(paths.map(p => split(p)[0]))].sort((a, b) => b.length - a.length)) for (let d = p; d.length >= MEDIA.length; d = split(d)[0]) try { const [up, n] = await this.file(d, false), h = await up.getDirectoryHandle(n); let any = false; for await (const _ of h.entries()) { any = true; break; } if (any) break; await up.removeEntry(n); } catch { break; } }
  /* Writes what plan() found: songs first, then the library files, and only then removes the old names. When something fails, everything new is taken away and every small file is put back. */
  async write() {
    const { write, remove } = this.todo, total = write.reduce((n, w) => n + w.node.size, 0); let done = 0; const fresh = [], old = [];
    for (const w of write) { if (w.old ? !await this.same(w.path, w.old) : await this.now(w.path)) throw new CardError('The card changed since it was read. Nothing was written: check it again.'); if (w.from && !await this.same(w.from, w.node)) throw new CardError('The card changed since it was read. Nothing was written: check it again.'); }
    if (!this.memory && write.some(w => w.old && w.path.startsWith('Saves/'))) throw new CardError('Your favorites and playlists could not be copied to this computer first, so nothing was changed. A private window can cause this.');
    try {
      if (this.memory) for (const { path, node } of changes(this.files, '/data', this.known).write) if (!path.startsWith('refresh/')) await this.store(this.memory, path, node);
      for (const w of write) {
        this.say({ step: 'writing', path: w.path, done, total }); if (w.old) { if (w.old.size <= SMALL) old.push([w.path, Made.of(await this.bytes(w.old, 0, w.old.size))]); } else fresh.push(w.path);
        await this.store(this.card, w.path, w.node, n => this.say({ step: 'writing', path: w.path, done: done += n, total }));
      }
    } catch (e) {
      const why = explain(e) || 'It was cancelled.'; let back = true;
      for (const p of fresh.reverse()) try { if (await this.now(p)) await this.drop(p); } catch { back = false; }        // first: it makes room on a full card
      for (const [p, n] of old.reverse()) try { const f = await this.now(p); if (!f || f.size !== n.size || !unchanged(await f.arrayBuffer(), n)) await this.store(this.card, p, n); } catch { back = false; }
      if (back) await this.tidy(fresh);
      throw new CardError(back ? `${why} The new files were taken off again and your library is as it was.` : `${why} The card could not be put back completely. Connect it again and run the check here once more: it finishes or repairs what is left.`);
    }
    const left = []; for (const p of remove) try { if (await this.now(p)) await this.drop(p); } catch { left.push(p); } await this.tidy(remove);
    return { left };
  }
}
const unchanged = (b, n) => { const x = new Uint8Array(b), y = n.bytes(); return x.every((v, i) => v === y[i]); };
const rank = w => !generated(w.path) ? 0 : w.path.endsWith('.tdb') ? 1 : 2;
