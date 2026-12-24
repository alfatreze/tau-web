// Which screens show each colour of a theme, found by changing one colour at a time in the real player. Writes src/data/role-use.json;  --check compares.
import fs from 'node:fs'; import { load } from '../src/player/screens.mjs'; import { SCREENS, show } from '../src/player/views.js'; import { BUILTIN, ROLE_KEYS, POLS, previewFile, snap, toHex } from '../src/card/themes.js';
const P = new URL('../public/player/', import.meta.url), rd = n => fs.readFileSync(new URL(n, P)), wasm = await WebAssembly.compile(rd('screens.wasm')), s = await load(wasm); s.boot({ meters: rd('tau-packs.bin'), cover: rd('cover.timg') });
const out = Object.fromEntries(ROLE_KEYS.map(k => [k, []])), base = { ...structuredClone(BUILTIN[1]), name: 'EDIT' }, set = (t, m) => { s.themes(previewFile(t)); s.theme(BUILTIN.length, m, 0); s.step(0); s.step(0); return s.raw(); };
for (const x of [...SCREENS, { id: 'vu', name: 'VU Master', vu: true }]) for (const [m, pol] of POLS.entries()) {
  if (x.vu) { s.meter(4); show(s, 'nowplaying'); } else { s.meter(0); show(s, x.id); } const a = set(base, m);
  for (const k of ROLE_KEYS) { const t = structuredClone(base); t[pol][k] = toHex(snap(t[pol][k]) ^ 0x8410); const b = set(t, m); if (a.some((v, i) => v !== b[i]) && !out[k].includes(x.id)) out[k].push(x.id); }
}
const f = new URL('../src/data/role-use.json', import.meta.url), txt = JSON.stringify(out, null, 1) + '\n';
if (process.argv.includes('--check')) { if (fs.readFileSync(f, 'utf8') !== txt) { console.error('role-use.json is stale: run tools/role-use.mjs'); process.exit(1); } } else { fs.writeFileSync(f, txt); console.log(txt); }
