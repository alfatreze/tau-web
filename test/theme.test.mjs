// The site's theme code against the player's own (the coming version's screens module).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as th from '../src/theme/theme.js'; import { own, wear, copyOf, seed, suggest } from '../src/theme/player.js'; import { load } from '../src/player/screens.mjs'; import { NEXT, show } from '../src/player/views.js';
const rd = n => fs.readFileSync(new URL('../public/player/' + n, import.meta.url)), start = async () => { const s = await load(await WebAssembly.compile(rd('next/screens.wasm'))); assert.ok(s.boot({ meters: rd('next/tau-packs.bin'), cover: rd('cover.timg') })); s.run(400); return s; };
const s = await start(), copies = th.BUILTIN.map((_, i) => copyOf(s, i));

test('the built-in themes are the player\'s, byte for byte', () => { assert.equal(s.x.scr_theme_count(), th.BUILTIN.length); th.BUILTIN.forEach((t, i) => { assert.deepEqual(th.encode(t, false), seed(s, i), t.name); assert.equal(t.names.length, t.light.accents.length); }); });
test('a copy passes every check, survives file and link, and looks like its source', () => copies.forEach((c, i) => {
  assert.deepEqual(th.problems(c), [], th.BUILTIN[i].name); assert.deepEqual(th.unreadable(c), [], th.BUILTIN[i].name); assert.deepEqual(th.fromCode(th.toCode(c)), c); assert.deepEqual(JSON.parse(th.text(c)), c); assert.deepEqual(th.clean(c), c);
  own(s, [c]); for (const m of [0, 1]) { const roles = () => Array.from({ length: 24 }, (_, r) => s.x.scr_role(r)); s.theme(i, m, 0); const a = roles(); wear(s, m, 0); const b = roles(); assert.deepEqual([b[1], b[4], b[13]], [a[1], a[4], a[13]], `${th.BUILTIN[i].name} ${m}`); }
}));
test('the player takes eight, and suggests readable colours', () => {
  own(s, copies.slice(0, 8)); const c = structuredClone(copies[0]); c.dark.text = '#101010'; c.dark.accents[1] = '#200000'; own(s, [c]);
  for (const [k, n] of [['text', 0], ['accents', 1]]) { const v = th.toHex(suggest(s, 0, k, n)); assert.ok(th.contrast(v, c.dark.bg) > 4.4, `${k} ${v}`); } assert.equal(suggest(s, 0, 'accents', 0), th.snap(c.dark.accents[0])); assert.match(th.unreadable(c).join(), /dark: the text/);
});
test('refusals', () => {
  const c = copies[0], no = (x, re) => assert.match(th.problems(x).join('|'), re), d = p => ({ ...c, dark: { ...c.dark, ...p } });
  no(null, /not a theme/); no([], /not a theme/); no({}, /not a Tau theme/); no({ name: 'X', dark: { text_primary: '#FFFFFF' } }, /TAU 0\.8/); no({ ...c, version: 2 }, /newer/); no({ ...c, name: 'TAU' }, /built-in/); for (const n of ['', 'lower', 'A'.repeat(12), ' X', 5]) no({ ...c, name: n }, /1 to 11/);
  no({ ...c, flags: ['toString'] }, /unknown/); no({ ...c, flags: 1 }, /unknown/); no({ ...c, floors: { acc: 99, dim: 45, zone: 30 } }, /limits/); no({ ...c, light: null }, /light colours are missing/); no(d({ bg: 'red' }), /background/); no(d({ zones: ['#000000'] }), /three/); no(d({ accents: [] }), /1 to 11/); no(d({ accents: Array(12).fill('#000000') }), /1 to 11/); no(d({ accents: ['#000000'] }), /same number/);
  assert.throws(() => th.fromCode('AAAA')); assert.throws(() => th.fromCode('A'.repeat(120)));
});
test('every colour reads back as itself', () => { for (let c = 0; c < 65536; c++) if (th.snap(th.toHex(c)) !== c) assert.fail(String(c)); });
test('each screen of the coming player looks the same whatever was open before, and all differ', async () => {
  const pic = (q, id) => { show(q, id, NEXT); return `${q.state.view}:${Buffer.from(q.raw().slice(0, 400 * 360).buffer).toString('base64')}`; }, still = NEXT.filter(x => !['nowplaying', 'fullscreen', 'configure', 'equalizer', 'vu'].includes(x.id)), fresh = [], q = await start(), copy = [copyOf(q, 3)];
  for (const x of still) { const one = await start(); own(one, copy); wear(one, 1, 0); fresh.push(pic(one, x.id)); } assert.equal(new Set(fresh).size, fresh.length);
  own(q, copy); wear(q, 1, 0); for (let i = 0; i < 150; i++) { const n = i * 7 % NEXT.length + i % 5, x = NEXT[n % NEXT.length]; const now = pic(q, x.id), k = still.indexOf(x); if (k >= 0) assert.ok(now === fresh[k], `${x.name}, step ${i}`); } assert.equal(q.state.fault, 0);
});
