import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { gunzipSync } from 'node:zlib'; import { createHash } from 'node:crypto';
import { read, commit, section, SIZE, BANK, THEMES } from '../src/card/user-file.js'; import { themesOn, planThemes, MAX } from '../src/card/themes.js'; import { Card, apply, USER } from '../src/card/card.js';
import { BUILTIN, encode, decode } from '../src/theme/theme.js'; import { fakeCard, fakeMemory } from './fake-card.mjs'; fakeMemory();
const fix = n => fs.readFileSync(new URL('./fixtures/' + n, import.meta.url)), g = JSON.parse(fix('tau-user.json')), used = new Uint8Array(gunzipSync(fix('tau-user.bin.gz'))), sha = b => createHash('sha256').update(b).digest('hex');
const slots = fs.readFileSync(new URL('../src/data/data-slots.json', import.meta.url)), tau = (v = '0.9.0', d = slots) => ({ 'Cores/alfatreze.TAU/core.json': JSON.stringify({ core: { metadata: { version: v } } }), 'Cores/alfatreze.TAU/data.json': d, 'Assets/x/y': '' });
const open = async files => { const f = fakeCard(files); return [f, await Card.open(f.handle)]; }, theme = (name, i = 1) => encode({ ...BUILTIN[i], name });

test('every edit gives the same bytes as the player’s own code', () => { for (const [n, start] of [['used', used], ['zero', new Uint8Array(SIZE)], ['erased', new Uint8Array(SIZE).fill(255)]]) { let b = start; g.blobs.forEach((x, i) => { b = commit(b, THEMES, new Uint8Array(Buffer.from(x, 'hex'))); assert.equal(sha(b), g.after[n][i], `${n} ${i}`); }); } });
test('the other half of the file, favorites, counts, playlists and unknown parts stay', () => {
  const withMore = commit(used, 'NEWS', new Uint8Array([1, 2, 3, 4, 5])), was = read(withMore), b = commit(withMore, THEMES, new Uint8Array(4)), now = read(b); assert.equal(now.at, 1 - was.at); assert.equal(now.seq, was.seq + 1); assert.equal(now.build, was.build);
  for (const s of was.sections) assert.deepEqual(section(now, s.id), s.data, s.id); assert.deepEqual(b.subarray(was.at * BANK, (was.at + 1) * BANK), withMore.subarray(was.at * BANK, (was.at + 1) * BANK), 'what was valid is not touched');
  for (const cut of [1, 40, 9000, 50000]) { const torn = b.slice(); torn.set(new Uint8Array(BANK - cut), now.at * BANK + cut); assert.deepEqual(read(torn).sections, was.sections, 'a write that was cut short: the old state'); }
});
test('damage, other sizes and newer files are told apart', () => { const b = used.slice(); b[HDR(0)] ^= 1; b[HDR(1)] ^= 1; assert.equal(read(b).state, 'damaged'); assert.equal(read(new Uint8Array(9)).state, 'size'); const n = used.slice(); n[4] = 2; assert.equal(read(n).state, 'newer'); assert.throws(() => commit(n, THEMES, new Uint8Array(4))); });
const HDR = i => i * BANK + 60;
test('it says so when playlists leave no room', () => assert.equal(commit(commit(new Uint8Array(SIZE), 'PLST', new Uint8Array(10156)), THEMES, new Uint8Array(4 + 8 * 90)), null));

test('themes on a card: add, change, take off, nothing else moves', async () => {
  const [f, c] = await open({ ...tau(), [USER]: used, 'Assets/tau/common/a.mp3': 'music' }), before = f.snapshot(); let st = await themesOn(c); assert.deepEqual(st.names, []);
  await apply(c, planThemes(st, [theme('DUSK'), theme('DAWN', 2)], ['Add'])); st = await themesOn(c); assert.deepEqual(st.names, ['DUSK', 'DAWN']); assert.equal(planThemes(st, st.list, []).files.length, 0);
  await apply(c, planThemes(st, [theme('NIGHT', 4), st.list[1]], ['Change'])); st = await themesOn(c); assert.deepEqual(st.names, ['NIGHT', 'DAWN']); assert.deepEqual(decode(st.list[0]).dark, decode(theme('X', 4)).dark);
  await apply(c, planThemes(st, [st.list[1]], ['Remove'])); st = await themesOn(c); assert.deepEqual(st.names, ['DAWN']);
  const after = f.snapshot(), old = read(used), now = read(f.get(USER)); delete after[USER]; delete before[USER]; assert.deepEqual(after, before); for (const s of old.sections) if (s.id !== THEMES) assert.deepEqual(section(now, s.id), s.data);
  assert.throws(() => planThemes(st, Array(MAX + 1).fill(st.list[0]), []), /at most 8/);
});
test('a file the Pocket made and TAU has not used yet works', async () => { for (const x of [0, 255]) { const [, c] = await open({ ...tau(), [USER]: new Uint8Array(SIZE).fill(x) }); await apply(c, planThemes(await themesOn(c), [theme('A')], [])); assert.deepEqual((await themesOn(c)).names, ['A']); } });
test('refusals: no TAU, 0.8, no file, wrong size, damaged, damaged themes', async () => {
  const no = async (files, m, needs) => { const [, c] = await open(files); await assert.rejects(themesOn(c), e => { assert.match(e.message, m); assert.equal(e.needs, needs); return true; }); }; const bad = used.slice(); bad[60] ^= 1; bad[BANK + 60] ^= 1;
  await no({ 'Cores/x/y': '', 'Assets/x/y': '' }, /not on this card/, 'tau'); await no(tau('0.8.0', JSON.stringify({ data: { data_slots: [{ filename: 'tau-meters.bin' }] } })), /came with TAU 0\.9/, 'tau'); await no(tau(), /Start TAU on the Pocket once/); await no({ ...tau(), [USER]: 'x' }, /wrong size/); await no({ ...tau(), [USER]: bad }, /damaged/);
  const t = theme('A'); t[13] = 0; await no({ ...tau(), [USER]: commit(used, THEMES, new Uint8Array([1, 1, 0, 0, ...t])) }, /themes saved on this card are damaged/);
});
