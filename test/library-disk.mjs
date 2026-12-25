// Runs the library engine in Node on folders of the disk, which are only read; for the tests and for comparing with the native build.
import fs from 'node:fs'; import path from 'node:path';
import { Files, Source, changes } from '../src/library/files.js'; import { run } from '../src/library/wasi.js';
export const engine = () => WebAssembly.compile(fs.readFileSync(new URL('../public/engine/library.wasm', import.meta.url)));
export function load(files, dir, at) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name); if (e.isDirectory()) { files.dir(at + '/' + e.name); load(files, p, at + '/' + e.name); continue; } if (!e.isFile()) continue;
    const s = fs.statSync(p), slice = (a, b) => { const f = fs.openSync(p, 'r'), out = new Uint8Array(b - a); fs.readSync(f, out, 0, b - a, a); fs.closeSync(f); return out; }; files.put(at + '/' + e.name, new Source(s.size, Math.floor(s.mtimeMs), slice, p));
  }
}
export async function update(module, { card, data, songs = [], even }) {
  const files = new Files(); files.dir('/card'); files.dir('/data'); files.dir('/in'); if (typeof card === 'string') load(files, card, '/card'); else card(files); if (data) load(files, data, '/data');
  for (const s of songs) load(files, s, '/in/' + path.basename(s)); const before = files.all('/card'), lines = [];
  await run(module, ['library', 'update', '/card', '/data', ...(even ? ['--even'] : []), ...songs.map(s => '/in/' + path.basename(s))], files, ['/card', '/data', '/in'], l => lines.push(JSON.parse(l)));
  const last = lines.at(-1); return { files, lines, result: last.result, error: last.error, diff: changes(files, '/card', before) };
}
