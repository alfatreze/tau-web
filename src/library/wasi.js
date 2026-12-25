// Runs a WebAssembly command (WASI preview 1) on the files in memory: what the library engine asks of an operating system, and nothing more. It has no way to reach the network.
import { Files, Made, Fail, E } from './files.js';
const enc = new TextEncoder(), dec = new TextDecoder();
class Exit extends Error {}
/* args: the command line. folders: the top folders it may see. line(text): each line it prints. -> what it printed on the error output */
export async function run(module, args, files, folders, line) {
  let mem, errors = '', printed = '';
  const fds = [null, { out: 1 }, { out: 2 }, ...folders.map(f => ({ path: f, node: files.dir(f), pre: f }))], argv = args.map(a => enc.encode(a + '\0'));
  const v = () => new DataView(mem.buffer), u8 = (p, n) => new Uint8Array(mem.buffer, p, n), str = (p, n) => dec.decode(u8(p, n).slice()), u64 = (p, n) => v().setBigUint64(p, BigInt(n), true);
  const fd = n => { const f = fds[n]; if (!f) throw new Fail(E.BADF); return f; }, at = (d, p, n) => { const f = fd(d); if (f.path == null) throw new Fail(E.BADF); const s = str(p, n); return f.path + '/' + s; };
  const stat = (p, node) => { u8(p, 64).fill(0); const dir = files.isDir(node); node.ino ??= Math.floor(Math.random() * 2 ** 48) + 1e6; u64(p + 8, node.ino); v().setUint8(p + 16, dir ? 3 : 4); u64(p + 24, 1); if (!dir) { u64(p + 32, node.size); for (const o of [40, 48, 56]) u64(p + o, Math.round(node.mtime) * 1e6); } };
  const say = (which, b) => { if (which === 2) { errors += dec.decode(b.slice()); return; } printed += dec.decode(b.slice(), { stream: true }); let i; while ((i = printed.indexOf('\n')) >= 0) { const l = printed.slice(0, i); printed = printed.slice(i + 1); line(l); } };
  const vec = (p, n) => Array.from({ length: n }, (_, i) => [v().getUint32(p + 8 * i, true), v().getUint32(p + 8 * i + 4, true)]);
  const calls = {
    args_sizes_get(n, s) { v().setUint32(n, argv.length, true); v().setUint32(s, argv.reduce((a, b) => a + b.length, 0), true); },
    args_get(p, b) { for (const a of argv) { v().setUint32(p, b, true); u8(b, a.length).set(a); p += 4; b += a.length; } },
    environ_sizes_get(n, s) { v().setUint32(n, 0, true); v().setUint32(s, 0, true); }, environ_get() {},
    random_get(p, n) { for (let i = 0; i < n; i += 65536) crypto.getRandomValues(u8(p + i, Math.min(65536, n - i))); },
    clock_time_get(id, _, p) { v().setBigUint64(p, BigInt(Math.round((id === 0 ? Date.now() : performance.now()) * 1000)) * 1000n, true); },
    proc_exit(code) { throw Object.assign(new Exit('exit'), { code }); }, sched_yield() {}, fd_sync() {}, fd_datasync() {},
    fd_close(n) { fd(n); fds[n] = null; },
    fd_prestat_get(n, p) { const f = fd(n); if (!f.pre) throw new Fail(E.BADF); v().setUint32(p, 0, true); v().setUint32(p + 4, enc.encode(f.pre).length, true); },
    fd_prestat_dir_name(n, p, l) { u8(p, l).set(enc.encode(fd(n).pre)); },
    fd_fdstat_get(n, p) { const f = fd(n); u8(p, 24).fill(0); v().setUint8(p, f.out ? 2 : files.isDir(f.node) ? 3 : 4); v().setUint16(p + 2, f.append ? 1 : 0, true); u64(p + 8, 0x1fffffff); u64(p + 16, 0x1fffffff); },
    fd_fdstat_set_flags(n, flags) { fd(n).append = !!(flags & 1); },
    fd_filestat_get(n, p) { const f = fd(n); if (f.out) { u8(p, 64).fill(0); v().setUint8(p + 16, 2); return; } stat(p, f.node); },
    fd_filestat_set_size(n, size) { own(fd(n)).cut(Number(size)); }, fd_filestat_set_times() {},
    fd_read(n, p, c, r) { const f = fd(n); if (f.out || files.isDir(f.node)) throw new Fail(E.ISDIR); let t = 0; for (const [b, l] of vec(p, c)) { const x = f.node.read(f.pos, l); u8(b, x.length).set(x); f.pos += x.length; t += x.length; if (x.length < l) break; } v().setUint32(r, t, true); },
    fd_write(n, p, c, r) { const f = fd(n); let t = 0; for (const [b, l] of vec(p, c)) { if (!l) continue; if (f.out) say(f.out, u8(b, l)); else { const o = own(f); if (f.append) f.pos = o.size; o.write(f.pos, u8(b, l)); f.pos += l; } t += l; } v().setUint32(r, t, true); },
    fd_seek(n, d, how, r) { const f = fd(n), to = Number(d) + (how === 0 ? 0 : how === 1 ? f.pos : f.node.size); if (to < 0) throw new Fail(E.INVAL); f.pos = to; u64(r, to); },
    fd_tell(n, r) { u64(r, fd(n).pos); },
    fd_readdir(n, p, len, cookie, r) {
      const f = fd(n); if (!files.isDir(f.node)) throw new Fail(E.NOTDIR); if (cookie === 0n || !f.list) f.list = [['.', f.node], ['..', f.node], ...[...f.node.kids.values()].map(k => [k.name, k.node])];
      let used = 0; for (let i = Number(cookie); i < f.list.length && used < len; i++) { const [name, node] = f.list[i], b = enc.encode(name), h = new Uint8Array(24 + b.length), d = new DataView(h.buffer); node.ino ??= Math.floor(Math.random() * 2 ** 48) + 1e6; d.setBigUint64(0, BigInt(i + 1), true); d.setBigUint64(8, BigInt(node.ino), true); d.setUint32(16, b.length, true); d.setUint8(20, files.isDir(node) ? 3 : 4); h.set(b, 24); const k = Math.min(h.length, len - used); u8(p + used, k).set(h.subarray(0, k)); used += k; }
      v().setUint32(r, used, true);
    },
    path_filestat_get(d, _, p, n, r) { const x = files.find(at(d, p, n)); if (!x) throw new Fail(E.NOENT); stat(r, x); }, path_filestat_set_times() {},
    path_create_directory(d, p, n) { files.mkdir(at(d, p, n)); }, path_remove_directory(d, p, n) { files.unlink(at(d, p, n), true); }, path_unlink_file(d, p, n) { files.unlink(at(d, p, n), false); },
    path_rename(d, p, n, e, q, m) { files.rename(at(d, p, n), at(e, q, m)); }, path_link(d, _, p, n, e, q, m) { files.link(at(d, p, n), at(e, q, m)); }, path_readlink() { throw new Fail(E.INVAL); },
    path_open(d, _, p, n, how, rights, __, flags, r) {
      const path = at(d, p, n), [create, folder, fresh, cut] = [1, 2, 4, 8].map(b => how & b); let node = files.find(path); if (node && create && fresh) throw new Fail(E.EXIST);
      if (!node) { if (!create) throw new Fail(E.NOENT); const [up, name] = files.above(path); node = new Made(); files.put(path, node); void up; void name; }
      if (folder && !files.isDir(node)) throw new Fail(E.NOTDIR); if (files.isDir(node) && (cut || BigInt.asUintN(64, rights) & 64n && !folder)) throw new Fail(E.ISDIR);
      const f = { path, node, pos: 0, append: !!(flags & 1) }; if (cut) { f.node = new Made(); files.put(path, f.node); } fds.push(f); v().setUint32(r, fds.length - 1, true);
    },
  };
  /* a file that is only read becomes its own copy at the first write */
  const own = f => { if (!(f.node instanceof Made)) { const m = new Made(); for (let o = 0; o < f.node.size; o += 1 << 20) m.write(o, f.node.read(o, 1 << 20)); f.node = m; files.put(f.path, m); } return f.node; };
  const imports = new Proxy({}, { get: (_, name) => (...a) => { if (!calls[name]) return E.NOSYS; try { calls[name](...a); return 0; } catch (e) { if (e instanceof Fail) return e.code; throw e; } }, has: () => true });
  const inst = await WebAssembly.instantiate(module, Object.fromEntries([['wasi_snapshot_preview1', Object.fromEntries(WebAssembly.Module.imports(module).map(i => [i.name, imports[i.name]]))]]));
  mem = inst.exports.memory;
  try { inst.exports._start(); } catch (e) { if (!(e instanceof Exit) || e.code) throw Object.assign(new Error('The library engine stopped: ' + (errors.trim() || e.message)), { cause: e }); }
  return errors;
}
void Files;
