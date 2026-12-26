import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { engine } from './library-disk.mjs'; import { fakeCard } from './fake-card.mjs'; import { Job } from '../src/library/job.js'; import { Files, Made, Source, changes } from '../src/library/files.js';
const eng = await engine(), json = o => JSON.stringify(o), C = 'Assets/tau/common/';
// fake files keep their bytes in memory, so "at once" is simple
const card = (extra = {}, hooks = {}) => fakeCard({ 'Cores/alfatreze.TAU/core.json': json({ core: { metadata: { version: '0.8.0', platform_ids: ['tau'], shortname: 'TAU', author: 'alfatreze' } } }), 'Cores/alfatreze.TAU/data.json': json({ data: { data_slots: [] } }), 'Assets/tau/alfatreze.TAU/tau.rom': 'rom', ...extra }, hooks);
/* a tiny real MP3: an ID3 tag and silent MPEG-1 layer 3 frames */
export function mp3(title, artist = 'Ada', album = 'Copper', seed = 0) {
  const f = (id, t) => { const b = Buffer.from('\0' + t, 'latin1'), h = Buffer.alloc(10); h.write(id); h.writeUInt32BE(b.length, 4); return Buffer.concat([h, b]); }, body = Buffer.concat([f('TIT2', title), f('TPE1', artist), f('TALB', album)]), h = Buffer.from([73, 68, 51, 3, 0, 0, 0, 0, body.length >> 7, body.length & 127]);
  const frame = Buffer.alloc(417); frame.set([0xff, 0xfb, 0x90, 0x64]); frame[416] = seed; return Buffer.concat([h, body, ...Array(40).fill(frame)]);
}
const job = c => { const said = [], j = new Job({ card: c.handle, memory: null, engine: eng, sync: b => b.now(), say: m => said.push(m) }); j.said = said; return j; };
class Bytes { constructor(b, mtime = 1e12) { this.b = new Uint8Array(b); this.size = this.b.length; this.lastModified = mtime; } slice(a, b) { return new Bytes(this.b.subarray(a, b)); } now() { return this.b.slice(); } async arrayBuffer() { return this.b.slice().buffer; } }
const own = (path, b) => ({ path, file: new Bytes(b) });

test('new songs reach the card with a library, and a second look finds nothing to do', async () => {
  const c = card(), j = job(c), p = await j.plan([own('Copper/01 One.mp3', mp3('One')), own('Copper/02 Two.mp3', mp3('Two', 'Ada', 'Copper', 1)), own('Copper/.DS_Store', Buffer.from('x')), own('Copper/notes.pdf', Buffer.from('x'))]);
  assert.equal(p.report.added, 2); assert.deepEqual(c.log, [], 'planning writes nothing'); await j.write();
  assert.deepEqual(Buffer.from(c.get(C + 'Copper/01 One.mp3')), mp3('One')); assert.equal(Buffer.from(c.get(C + 'tau-library.tdb')).subarray(0, 4).toString(), 'TLIB'); assert.ok(c.log.indexOf(C + 'Copper/02 Two.mp3') < c.log.indexOf(C + 'tau-library.tdb'), 'the library comes after the songs');
  const again = await job(c).plan(); assert.deepEqual([again.write, again.remove], [[], []]);
  const l = await job(c).look(); assert.equal(l.state.tracks, 2); assert.deepEqual(l.albums, [{ title: 'Copper', artist: 'Ada', tracks: 2 }]);
});
test('songs copied by hand under names the Pocket cannot open get a new name, and the old one goes last', async () => {
  const c = card({ [C + 'テスト/01 ❤ one.mp3']: mp3('One') }), j = job(c), p = await j.plan(); assert.equal(p.report.renamed, 2); assert.deepEqual(p.remove, [C + 'テスト/01 ❤ one.mp3']); await j.write();
  const names = Object.keys(c.snapshot()).filter(n => n.endsWith('.mp3')); assert.equal(names.length, 1); assert.match(names[0], /^[\x20-\x7e]+$/); assert.deepEqual(Buffer.from(c.get(names[0])), mp3('One')); assert.ok(!Object.keys(c.snapshot()).some(n => n.includes('テスト')));
});
for (const [name, hooks] of [['a full card', { fail: p => p.endsWith('tau-library.tdb') && 'QuotaExceededError' }], ['a song that reads back wrong', { corrupt: p => p.includes('02 Two') }]]) test(`${name}: everything is as it was`, async () => {
  const c = card({ [C + 'Old/01 Old.mp3']: mp3('Old') }); const first = job(c); await first.plan(); await first.write(); const was = c.snapshot(); Object.assign(c.hooks, hooks);
  const j = job(c); await j.plan([own('New/01 One.mp3', mp3('One')), own('New/02 Two.mp3', mp3('Two'))]); await assert.rejects(j.write(), /as it was/); delete c.hooks.fail; delete c.hooks.corrupt; assert.deepEqual(c.snapshot(), was);
});
test('a card that changed after the plan is not written', async () => { const c = card({ [C + 'A/1.mp3']: mp3('One') }), j = job(c); await j.plan([own('B/2.mp3', mp3('Two'))]); c.put(C + 'B/2.mp3', new Uint8Array(5)); const was = c.snapshot(); await assert.rejects(j.write(), /changed/); assert.deepEqual(c.snapshot(), was); });
test('a song that cannot be read is left out, the others go on', async () => {
  const wav = Buffer.alloc(44 + 88200); wav.write('RIFF'); wav.writeUInt32LE(88236, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(44100, 24); wav.writeUInt32LE(88200, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(88200, 40);
  const { report, write } = await job(card()).plan([own('Mix/1 good.wav', wav), own('Mix/2 bad.wav', wav.subarray(0, 30)), own('Mix/3 bad.ogg', Buffer.from('nothing')), own('Mix/4.mp3', mp3('Four'))]);
  assert.equal(report.converted, 1); assert.deepEqual(report.skipped.map(s => s.file).sort(), ['/in/Mix/2 bad.wav', '/in/Mix/3 bad.ogg']); assert.deepEqual(write.map(w => w.path).filter(p => /Mix\//.test(p)), [C + 'Mix/1 good.flac', C + 'Mix/4.mp3']);
});
test('the file layer: names, copies and changes', () => {
  const f = new Files(), src = new Source(3, 1, (a, b) => new Uint8Array([1, 2, 3]).slice(a, b)); f.put('/card/Album/a.mp3', src); const before = f.all('/card'); assert.equal(f.find('/card/ALBUM/A.MP3'), src);
  f.link('/card/Album/a.mp3', '/card/Album/b.mp3'); f.rename('/card/Album/a.mp3', '/card/Album/c.mp3'); f.put('/card/n', Made.of(new Uint8Array([9]))); const d = changes(f, '/card', before);
  assert.deepEqual(d.write.map(w => [w.path, w.from]), [['Album/b.mp3', 'Album/a.mp3'], ['Album/c.mp3', 'Album/a.mp3'], ['n', null]]); assert.deepEqual(d.remove, ['Album/a.mp3']); assert.throws(() => f.unlink('/card/Album', true), /55/);
  const m = new Made(); m.write((1 << 20) - 1, new Uint8Array([5, 6])); assert.deepEqual([...m.read((1 << 20) - 1, 9)], [5, 6]); m.cut(1 << 20); m.cut((1 << 20) + 1); assert.equal(m.read(1 << 20, 1)[0], 0);
});
test('the engine file is the one the licence list was made for, and asks for no network', () => { const imports = WebAssembly.Module.imports(eng); assert.ok(imports.every(i => i.module === 'wasi_snapshot_preview1' && !i.name.startsWith('sock_'))); const n = fs.readFileSync(new URL('../public/engine/NOTICES.txt', import.meta.url), 'utf8'); assert.match(n, /symphonia .*MPL-2.0/); assert.match(n, /Mozilla Public License Version 2.0/); });
test('single songs with their lyrics, a picture and other files beside them', async () => {
  const slots = JSON.parse(fs.readFileSync(new URL('../src/data/data-slots.json', import.meta.url))), c = card({ 'Cores/alfatreze.TAU/core.json': json({ core: { metadata: { version: '0.9.0', platform_ids: ['tau'], shortname: 'TAU', author: 'alfatreze' } } }), 'Cores/alfatreze.TAU/data.json': json(slots) });
  const p = await job(c).plan([own('One.mp3', mp3('One')), own('One.lrc', Buffer.from('[00:00.00]Hello\n[00:01.00]World\n')), own('notes.pdf', Buffer.from('x')), own('list.txt', Buffer.from('x'))]), w = p.write.map(x => x.path.replace(C, ''));
  assert.equal(p.report.added, 2, 'the song and its words'); assert.ok(w.includes('One.mp3') && w.includes('One.lrc'), w.join()); assert.ok(w.includes('tau-lyrics.bin'), w.join()); assert.ok(!w.some(x => /pdf|txt/.test(x)), w.join());
});
test('damaged pictures do not stop the music: in a folder, on the card, inside a song', async () => {
  const pic = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200)]), body = Buffer.concat([Buffer.from('\0image/jpeg\0\x03\0', 'latin1'), pic]), h = Buffer.alloc(10); h.write('APIC'); h.writeUInt32BE(body.length, 4);
  const plain = mp3('Three', 'Ada', 'Inside'), tag = 10 + (plain[6] << 21 | plain[7] << 14 | plain[8] << 7 | plain[9]), inside = Buffer.concat([plain.subarray(0, tag), h, body, plain.subarray(tag)]), n = tag - 10 + h.length + body.length; for (let i = 0; i < 4; i++) inside[6 + i] = n >> 7 * (3 - i) & 127;
  const c = card({ [C + 'Old/1.mp3']: mp3('Old'), [C + 'Old/cover.jpg']: Buffer.from('RIFF....WEBP') }), j = job(c), p = await j.plan([own('New/2.mp3', mp3('Two')), own('New/front.png', pic), own('Inside/3.mp3', inside)]);
  assert.equal(p.report.added, 2); assert.deepEqual(p.remove, []); const left = p.report.skipped.map(s => s.file).sort(); assert.ok(left.includes('/in/New/front.png') && left.includes('/card/' + C + 'Old/cover.jpg') && left.includes('/in/Inside/3.mp3'), left.join()); await j.write();
  assert.ok(c.get(C + 'New/2.mp3') && c.get(C + 'Inside/3.mp3')); assert.equal(Buffer.from(c.get(C + 'Old/cover.jpg')).toString(), 'RIFF....WEBP'); assert.deepEqual((await job(c).plan()).write, []);
});
