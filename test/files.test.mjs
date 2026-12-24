// The site's file code against vectors made by the player's own Python tools (tools/make-golden.py).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { sha256, crc32, view } from '../src/card/bytes.js';
import { compose, parse, entriesOf, needs, CODES } from '../src/card/meter-bin.js';
import { readPackage } from '../src/card/tmeter.js';
import * as th from '../src/card/themes.js';
const fx = n => new Uint8Array(fs.readFileSync(new URL('./fixtures/' + n, import.meta.url))), g = JSON.parse(fs.readFileSync(new URL('./fixtures/golden.json', import.meta.url))), un = s => new Uint8Array(Buffer.from(s, 'base64'));
const pk = await Promise.all(g.packages.map(n => readPackage(fx(n)))), full = compose(pk.map(p => p.entry));

test('packages compose to the same bytes as the Python tool', async () => { for (const p of pk) assert.deepEqual(p.why, []); assert.equal(await sha256(full), g.compose); });
test('a card file read and composed again is identical', () => { assert.deepEqual(compose(entriesOf(full)), full); const own = fx('../../public/player/tau-packs.bin'); assert.deepEqual(compose(entriesOf(own)), own); });
const code = b => { try { parse(b); return 0; } catch (e) { return e.code ?? String(e); } };
test('400 damaged meter files get the reference reader\'s code', () => {
  const seen = new Set();
  for (const [at, v, fix, want] of g.bins) { const b = full.slice(), d = view(b); b[at] ^= v; if (fix) { const po = d.getUint32(24, true); if (po >= 40 && po <= b.length) d.setUint32(32, crc32(b.subarray(40, po)), true); d.setUint32(b.length - 4, crc32(b.subarray(40, -4)), true); } assert.equal(code(b), want, `byte ${at} ^ ${v} fix ${fix}: ${CODES[want]}`); seen.add(want); }
  assert.ok(seen.size >= 8, `codes reached: ${[...seen].map(c => CODES[c])}`);
  for (const [n, want] of g.cuts) assert.equal(code(full.subarray(0, n)), want, `cut to ${n}`);
});
for (const [name, [b, want]] of Object.entries(g.cases)) test(`package: ${name}`, async () => { const r = await readPackage(un(b)); assert.equal(r.ok, want === 0, r.why.join('; ')); if (want > 0) assert.equal(r.why.length, want, r.why.join('; ')); });
test('needs', () => { assert.equal(needs(0x0102, 0x0008, 0x0008), ''); assert.match(needs(0x0103, 0, 8), /newer TAU/); assert.match(needs(0x0201, 0, 8), /newer TAU/); assert.match(needs(0x0102, 0x0009, 8), /TAU 0.9/); });
test('colour maths equals the Python tools', () => {
  for (const [h, c] of g.snap) assert.equal(th.snap(h), c, h);
  for (let c = 0; c < 65536; c++) if (th.snap(th.toHex(c)) !== c) assert.fail('hex round trip ' + c);
  for (const [a, b, r] of g.contrast) assert.ok(Math.abs(th.contrast(a, b) - r) < 1e-9);
  for (const [c, eff, top, l] of g.accent) { assert.equal(th.accentOf(c, 'light'), eff); assert.equal(th.gradTop(c, l), top); }
});
test('80 changed themes: the same verdict', () => { let bad = 0; for (const [t, n] of g.verdicts) { const why = th.problems(t); assert.equal(why.length > 0, n > 0, JSON.stringify(why)); bad += n > 0; } assert.ok(bad > 10 && bad < 75); });
test('theme files are byte for byte the same', () => {
  const [sunset, sea] = g.themes.input, file = th.packContainer([{ tag: 'THEM', data: th.packThemes([sunset, sea]) }]); assert.deepEqual(file, un(g.themes.file));
  assert.deepEqual(th.parseAssets(file).themes, [th.clean(sunset), th.clean(sea)]);
  const w = th.withThemes(un(g.themes.with), [sunset, sea]), p = th.parseAssets(w); assert.deepEqual(p.sections.map(s => s.tag), ['METR', 'THEM', 'XYZW']); assert.deepEqual([...p.sections[0].data], [97, 98, 99]); assert.equal(p.themes.length, 2);
  assert.deepEqual(th.withThemes(un(g.themes.with), [sunset]), un(g.themes.with));
  for (let i = 0; i < file.length; i++) { const b = file.slice(); b[i] ^= 4; let ok = true; try { const r = th.parseAssets(b); ok = r.themes.length > 0; } catch { ok = false; } assert.ok(!ok, 'byte ' + i); }
});
test('theme rules', () => {
  const [s] = g.themes.input, no = (t, re) => assert.match(th.problems(t).join('|'), re);
  no({ ...s, name: 'TAU' }, /built-in/); no({ ...s, name: 'lower' }, /capital/); no({ ...s, name: 'A'.repeat(16) }, /15/); no(null, /not a theme/); no({ name: 'X' }, /dark colours are missing/); no({ ...s, dark: { ...s.dark, ok: 'red' } }, /ok is not a colour/); no({ ...s, dark: { ...s.dark, bg_luma: 5 } }, /bg_luma/);
  assert.throws(() => th.packThemes([s, s])); assert.throws(() => th.packThemes(Array(5).fill(s)));
});
