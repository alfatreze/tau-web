import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { fakeCard } from './fake-card.mjs'; import { Card, apply, BIN, PACKS, PRESETS } from '../src/card/card.js';
import { planMeters, meterFile } from '../src/card/install.js'; import { readPackage } from '../src/card/tmeter.js'; import { parse, compose, entriesOf } from '../src/card/meter-bin.js';
const rd = p => new Uint8Array(fs.readFileSync(new URL(p, import.meta.url))), g = JSON.parse(rd('./fixtures/golden.json').reduce((s, c) => s + String.fromCharCode(c), ''));
const [bars, liss, shift, tunnel] = await Promise.all(g.packages.map(n => readPackage(rd('./fixtures/' + n)))), packs = rd('../public/player/tau-packs.bin');
const slots = n => JSON.stringify({ data: { data_slots: n.map(filename => ({ filename })) } }), base = (more = {}, s = ['tau-assets.bin', 'tau-packs.bin', 'tau-meters.bin'], v = '0.8.0') => ({ 'Cores/alfatreze.TAU/core.json': JSON.stringify({ core: { metadata: { version: v } } }), 'Cores/alfatreze.TAU/data.json': slots(s), [PACKS]: packs, 'Assets/other/keep.bin': 'x', ...more });
const open = async (files, hooks) => { const f = fakeCard(files, hooks); return [f, await Card.open(f.handle)]; }, names = b => parse(b).map(r => r.name), builtin = names(packs);

test('fresh 0.8.0 card: the built-in meters stay, the new one is last, presets arrive', async () => {
  const [f, c] = await open(base()), before = f.snapshot(), plan = await planMeters(c, [liss, tunnel]); assert.deepEqual(f.snapshot(), before, 'planning writes nothing');
  await apply(c, plan); assert.deepEqual(names(f.get(BIN)), [...builtin, 'LISSAJOUS', 'SIGNAL TUNNEL']);
  const n = [...liss.files.keys()].filter(k => k.startsWith('presets/')).length; if (n) assert.ok(f.get(PRESETS + liss.entry.id.slice(0, 8) + '/index.tpi'));
  const after = f.snapshot(); for (const k of Object.keys(before)) assert.equal(after[k], before[k]);
  assert.equal((await planMeters(c, [liss])).files.length, 0, 'again: nothing to do');
});
test('existing meters keep order, hidden flag and versions; .prev is kept; removal works', async () => {
  const list = entriesOf(packs); [list[2], list[4]] = [list[4], list[2]]; list[3] = { ...list[3], flags: list[3].flags & ~1 }; const own = compose([...list, { ...liss.entry, version: [0, 0, 1] }]);
  const [f, c] = await open(base({ [BIN]: own })), plan = await planMeters(c, [liss, shift]); assert.match(plan.steps.join('|'), /Replace LISSAJOUS 0\.0\.1/); await apply(c, plan);
  const r = parse(f.get(BIN)); assert.deepEqual(r.map(x => x.name), [...parse(own).map(x => x.name), 'LISSAJOUS SHIFT']); assert.equal(r[3].flags & 1, 0); assert.deepEqual(f.get(BIN + '.prev'), own);
  await apply(c, await planMeters(c, [], [liss.entry.id])); assert.ok(!names(f.get(BIN)).includes('LISSAJOUS')); await assert.rejects(planMeters(c, [], [bars.entry.id]), /cannot be removed/);
});
test('presets already on the card are not touched', async () => { const p = PRESETS + tunnel.entry.id.slice(0, 8) + '/index.tpi', [f, c] = await open(base({ [p]: 'mine' })); await apply(c, await planMeters(c, [tunnel])); assert.equal(Buffer.from(f.get(p)).toString(), 'mine'); });
test('a damaged meter file is replaced from the built-in list, and kept', async () => { const [f, c] = await open(base({ [BIN]: 'junk' })), p = await planMeters(c, [liss]); assert.match(p.warnings[0], /damaged/); await apply(c, p); assert.deepEqual(names(f.get(BIN)), [...builtin, 'LISSAJOUS']); assert.equal(Buffer.from(f.get(BIN + '.prev')).toString(), 'junk'); });
test('refusals: no TAU, old TAU, newer interface, id clash, not a card', async () => {
  let [, c] = await open({ 'Cores/x/y': '' }).catch(() => [, null]); assert.equal(c, null); [, c] = await open({ 'Cores/x/y': '', 'Assets/z/y': '' }); await assert.rejects(planMeters(c, [liss]), /not on this card/);
  [, c] = await open(base({}, ['tau-assets.bin'], '0.7.5')); await assert.rejects(planMeters(c, [liss]), /0\.7\.5 .*cannot load/);
  [, c] = await open(base()); await assert.rejects(planMeters(c, [{ ...liss, abi: 0x0103 }]), /newer TAU/); await assert.rejects(planMeters(c, [{ ...liss, entry: { ...liss.entry, tauMin: 0x0009 } }]), /TAU 0\.9/); await assert.rejects(planMeters(c, [{ ...liss, entry: { ...liss.entry, id: bars.entry.id.slice(0, 8) + 'f'.repeat(24) } }]), /cannot tell apart/);
});
for (const [name, hooks, want] of [
  ['full card', { fail: p => p.endsWith('tau-meters.bin') && !p.done ? 'QuotaExceededError' : undefined }, /full.*as it was/], ['write-protected', { fail: () => 'NoModificationAllowedError' }, /lock switch/], ['bad read-back', { corrupt: (p, log) => p.endsWith('tau-meters.bin') && !log.includes(p) }, /not what was written.*as it was/]])
  test(`${name}: the card goes back to what it was`, async () => {
    const own = compose(entriesOf(packs)), [f, c] = await open(base({ [BIN]: own }), {}), before = f.snapshot(), plan = await planMeters(c, [tunnel]); let first = true;
    f.hooks.fail = hooks.fail && (p => { if (first || name === 'write-protected') { const e = hooks.fail(p); if (e) first = false; return e; } }); f.hooks.corrupt = hooks.corrupt;
    await assert.rejects(apply(c, plan), want); const after = f.snapshot(); delete after[BIN + '.prev']; for (const k of Object.keys(after)) if (!(k in before)) assert.fail('left behind ' + k); assert.deepEqual(after, before);
  });
test('unplugged: says so, and never treats the card as empty', async () => {
  const [f, c] = await open(base()), plan = await planMeters(c, [liss]); f.hooks.unplugged = true; await assert.rejects(planMeters(c, [liss]), { name: 'NotFoundError' }); await assert.rejects(apply(c, plan), { name: 'NotFoundError' });
  f.hooks.unplugged = false; f.hooks.fail = p => { if (p.endsWith('tau-meters.bin')) { f.hooks.unplugged = true; return 'NotFoundError'; } }; await assert.rejects(apply(c, plan), /could not be reached.*could not be put back/);
});
test('the card changed after the plan: nothing is written', async () => { const [f, c] = await open(base()), plan = await planMeters(c, [liss]); f.put(BIN, new Uint8Array([1])); await assert.rejects(apply(c, plan), /changed since/); assert.equal(f.log.length, 0); });
test('the download without a card is the same list', () => assert.deepEqual(names(meterFile(packs, [liss])), [...builtin, 'LISSAJOUS']));
const old = rd('./fixtures/tau-packs-0.8.bin');
test('a list made for 0.8, on a card that now has 0.9: built-in meters come up to date, Lyrics joins, order and hidden stay', async () => {
  const list = entriesOf(old); [list[2], list[4]] = [list[4], list[2]]; list[3] = { ...list[3], flags: list[3].flags & ~1 }; const own = compose([...list, liss.entry]), [f, c] = await open(base({ [BIN]: own }, undefined, '0.9.0')), plan = await planMeters(c, []);
  assert.match(plan.steps.join('|'), /Add LYRICS.*Update 7 built-in meters/); await apply(c, plan); const r = parse(f.get(BIN)); assert.deepEqual(r.map(x => x.name), [...parse(own).map(x => x.name), 'LYRICS']); assert.equal(r[3].flags & 1, 0); assert.ok(r.filter(x => builtin.includes(x.name)).every(x => x.abi === 0x0104));
  assert.equal((await planMeters(c, [])).files.length, 0, 'once'); const without = compose(entriesOf(f.get(BIN)).filter(e => e.name !== 'LYRICS')), [, d] = await open(base({ [BIN]: without }, undefined, '0.9.0')); assert.equal((await planMeters(d, [])).files.length, 0, 'a meter taken off a 0.9 list stays off');
});
test('the meter interface goes with the TAU on the card', async () => { const m = { ...liss, abi: 0x0104 }, [, a] = await open(base()), [, b] = await open(base({}, undefined, '0.9.0')); await assert.rejects(planMeters(a, [m]), /newer TAU/); assert.ok((await planMeters(b, [m])).files.length); });
test('the reason a card cannot be opened is the real one', async () => {
  const { unsupported } = await import('../src/card/card.js'), w = (isSecureContext, brands, userAgent = '', mobile = false) => ({ isSecureContext, navigator: { userAgent, userAgentData: brands && { mobile, brands: brands.map(brand => ({ brand })) } } });
  assert.match(unsupported(w(false, ['Chromium']))[0], /without https/); assert.match(unsupported(w(true, ['Chromium']))[0], /turned off/); assert.match(unsupported(w(true, null, 'Firefox'))[0], /This browser/); assert.match(unsupported(w(true, ['Chromium'], '', true))[0], /phone/);
});
