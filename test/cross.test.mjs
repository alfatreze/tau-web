// Tau Omega's own code (the library page's engine) and this site's writers on the same saved data: each must read, keep and carry over what the other wrote.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { engine } from './library-disk.mjs'; import { fakeCard, fakeMemory } from './fake-card.mjs'; import { mp3 } from './mp3.mjs'; import { Job } from '../src/library/job.js'; import { Card, apply, USER } from '../src/card/card.js';
import { read, commit, section, BANK, SIZE, THEMES } from '../src/card/user-file.js'; import { themesOn, themesIn, planThemes } from '../src/card/themes.js'; import { keepCopy, copies } from '../src/card/copies.js'; import { crc32, view, same, concat } from '../src/card/bytes.js';
import { BUILTIN, encode } from '../src/theme/theme.js';
const eng = await engine(), slots = fs.readFileSync(new URL('../src/data/data-slots.json', import.meta.url)), T = 'Assets/tau/common/tau-library.tdb', theme = (name, i = 1) => encode({ ...BUILTIN[i], name });
class Bytes { constructor(b) { this.b = new Uint8Array(b); this.size = this.b.length; this.lastModified = 1e12; } slice(a, b) { return new Bytes(this.b.subarray(a, b)); } now() { return this.b.slice(); } async arrayBuffer() { return this.b.slice().buffer; } }
const own = (path, b) => ({ path, file: new Bytes(b) }), start = user => fakeCard({ 'Cores/alfatreze.TAU/core.json': JSON.stringify({ core: { metadata: { version: '0.9.0', platform_ids: ['tau'], shortname: 'TAU', author: 'alfatreze' } } }), 'Cores/alfatreze.TAU/data.json': slots, 'Assets/tau/alfatreze.TAU/tau.rom': 'rom', [USER]: user });
const update = async (f, memory, songs) => { const j = new Job({ card: f.handle, memory, engine: eng, sync: b => b.now() }), p = await j.plan(songs); await j.write(); return p.report; };
/* the state as the player leaves it: bound to the library it was made with */
function bind(b, build) { const out = b.slice(), at = read(b).at * BANK, d = view(out), n = d.getUint16(at + 6, true), sums = []; d.setUint32(at + 12, build, true); for (let i = 0, p = at + 32; i < n; i++) { sums.push(out.slice(p + 8, p + 12)); p += 12 + (d.getUint32(p + 4, true) + 3 & ~3); } d.setUint32(at + 28, crc32(concat([out.slice(at, at + 28), ...sums])), true); assert.equal(read(out).state, 'ok'); return out; }
const stars = b => { const f = section(read(b), 'FAVS'), out = []; f.forEach((x, i) => { for (let k = 0; k < 8; k++) if (x >> k & 1) out.push(8 * i + k); }); return out; }, buildOf = tdb => view(tdb).getUint32(16, true);

for (const [name, blank] of [['zeros', 0], ['0xFF', 255]]) test(`themes put into a file the player has not used yet (${name}) do not disturb a library update`, async () => {
  const mem = fakeMemory(), f = start(new Uint8Array(SIZE).fill(blank)), c = await Card.open(f.handle), dir = await mem.handle.getDirectoryHandle('tau-library', { create: true });
  await apply(c, planThemes(await themesOn(c), [theme('DUSK')], ['Add'])); assert.equal(read(f.get(USER)).build, 0); assert.equal((await copies()).length, 0, 'there was nothing to keep'); const was = f.get(USER);
  const r = await update(f, dir, [own('Copper/01 One.mp3', mp3('One'))]); assert.deepEqual(r.notes, []); assert.deepEqual(f.get(USER), was); assert.deepEqual((await themesOn(c)).names, ['DUSK']);
});
test('favorites and themes both survive: the site writes themes, Omega’s code moves the favorites to a new library, the site writes again', async () => {
  const mem = fakeMemory(), f = start(new Uint8Array(SIZE)), c = await Card.open(f.handle), dir = await mem.handle.getDirectoryHandle('tau-library', { create: true });
  await update(f, dir, [own('Middle/01 One.mp3', mp3('One', 'Mia', 'Middle')), own('Middle/02 Two.mp3', mp3('Two', 'Mia', 'Middle', 1))]);
  const favs = new Uint8Array(2048); favs[0] = 2; const loose = commit(commit(f.get(USER), 'FAVS', favs), 'NEWS', new Uint8Array([7, 8, 9]));
  const build = buildOf(f.get(T)); f.put(USER, bind(loose, build)); await apply(c, planThemes(await themesOn(c), [theme('DUSK'), theme('DAWN', 2)], ['Add'])); const before = read(f.get(USER)); assert.equal(before.build, build);
  const r = await update(f, dir, [own('Alpha/01 New.mp3', mp3('New', 'Abe', 'Alpha', 3))]), now = read(f.get(USER));
  assert.deepEqual(r.notes, []); assert.equal(now.build, buildOf(f.get(T))); assert.notEqual(now.build, build); assert.equal(now.seq, before.seq + 1);
  assert.equal(stars(f.get(USER)).length, 1); assert.deepEqual(section(now, THEMES), section(before, THEMES)); assert.deepEqual([...section(now, 'NEWS')], [7, 8, 9]);
  const kept = await copies(); assert.ok(kept.length >= 2, 'one from the site, one from Omega’s code, in one folder'); assert.deepEqual(themesIn(kept.find(k => themesIn(k.data).length)?.data).length, 2);
  await apply(c, planThemes(await themesOn(c), [theme('NIGHT', 3)], ['Change'])); assert.deepEqual((await themesOn(c)).names, ['NIGHT']); assert.deepEqual(stars(f.get(USER)), [2], 'song Two, now third in the library'); assert.equal((await copies()).length, kept.length + 1);
});
test('no copy, no change: themes and the library', async () => {
  const f = start(commit(new Uint8Array(SIZE), THEMES, new Uint8Array([1, 0, 0, 0]))), c = await Card.open(f.handle), was = f.snapshot(), plan = planThemes(await themesOn(c), [theme('DUSK')], ['Add']);
  await assert.rejects(apply(c, plan, undefined, async () => { throw new Error('full'); }), /could not be copied.*nothing was changed/); assert.deepEqual(f.snapshot(), was);
  const j = new Job({ card: f.handle, memory: null, engine: eng, sync: b => b.now() }); await j.plan([own('A/1.mp3', mp3('One'))]); j.todo.write.push({ path: USER, old: j.files.find('/card/' + USER), node: j.files.find('/card/' + USER) }); await assert.rejects(j.write(), /could not be copied/); assert.deepEqual(f.snapshot(), was);
});
test('copies: the same content once, twenty at least, one a day for a month', async () => {
  const root = fakeCard({}).handle, now = 2e9, b = i => commit(new Uint8Array(SIZE), 'NEWS', new Uint8Array([i])); await keepCopy(b(0), root, now - 99); await keepCopy(b(0), root, now - 98); assert.equal((await copies(root)).length, 1);
  for (let i = 1; i < 60; i++) await keepCopy(b(i), root, now - (60 - i) * 86400); const list = await copies(root); assert.ok(list.length >= 29 && list.length <= 31, String(list.length)); assert.ok(list.every((x, i) => !i || list[i - 1].time >= x.time)); assert.ok(same(list[1].data, b(59)));
});
