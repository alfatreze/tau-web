// The site's file code against vectors made by the player's own Python tools (tools/make-golden.py).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { sha256, crc32, view } from '../src/card/bytes.js';
import { compose, parse, entriesOf, needs, CODES } from '../src/card/meter-bin.js';
import { readPackage } from '../src/card/tmeter.js';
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
