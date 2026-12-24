// The Worker against a real SQLite with D1's interface and a KV in memory.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { DatabaseSync } from 'node:sqlite'; import worker from '../worker/index.js'; import { clean, BUILTIN } from '../src/theme/theme.js';
const rd = p => new Uint8Array(fs.readFileSync(new URL(p, import.meta.url))), g = JSON.parse(fs.readFileSync(new URL('./fixtures/golden.json', import.meta.url))), [bars, liss, shift] = g.packages.map(n => rd('./fixtures/' + n)), sunset = { ...clean(BUILTIN[0]), name: 'SUNSET' }, KEY = 'a-long-test-key-1234';
function world(key = KEY) {
  const db = new DatabaseSync(':memory:'); db.exec(fs.readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8')); const kv = new Map();
  const st = (sql, args = []) => ({ bind: (...a) => st(sql, a), first: async () => db.prepare(sql).get(...args) ?? null, all: async () => ({ results: db.prepare(sql).all(...args).map(r => ({ ...r })) }), run: async () => db.prepare(sql).run(...args) });
  const env = { ADMIN_KEY: key, DB: { prepare: sql => st(sql), batch: async l => { for (const s of l) await s.run(); } }, FILES: { put: async (k, v) => kv.set(k, new Uint8Array(v)), delete: async k => kv.delete(k), get: async (k, t) => { const b = kv.get(k); return !b ? null : t === 'json' ? JSON.parse(new TextDecoder().decode(b)) : b.slice().buffer; } }, ASSETS: { fetch: async () => new Response('page') } };
  const call = async (path, o = {}) => { const r = await worker.fetch(new Request('https://x.test' + path, { ...o, headers: { 'cf-connecting-ip': o.ip || '1.1.1.1', ...o.headers } }), env); const type = r.headers.get('content-type') || ''; return { s: r.status, h: r.headers, b: type.includes('json') ? await r.json() : new Uint8Array(await r.arrayBuffer()) }; };
  const send = (kind, bytes, more = {}, o = {}) => { const f = new FormData(); f.set('kind', kind); f.set('file', new Blob([bytes]), 'x'); f.set('rights', 'yes'); for (const [k, v] of Object.entries(more)) f.set(k, v); return call('/api/submit', { method: 'POST', body: f, ...o }); };
  const adm = (path, o = {}) => call('/api/admin/' + path, { ...o, headers: { authorization: 'Bearer ' + KEY } }), decide = (id, action) => adm('decide', { method: 'POST', body: JSON.stringify({ id, action }) });
  return { db, kv, call, send, adm, decide };
}
const J = t => new TextEncoder().encode(JSON.stringify(t)), src = { source: 'https://example.org/code' };
test('meter: submit, wait, approve, listed, download, take down', async () => {
  const w = world(); let r = await w.send('meter', liss, src); assert.equal(r.s, 201, JSON.stringify(r.b)); assert.equal((await w.call('/api/items?kind=meter')).b.items.length, 0);
  const [it] = (await w.adm('items')).b.items; assert.equal(it.state, 'waiting'); assert.equal((await w.call('/api/file/' + it.id)).s, 404); assert.deepEqual((await w.adm('file/' + it.id)).b, liss);
  assert.equal((await w.decide(it.id, 'approve')).s, 200); const [p] = (await w.call('/api/items?kind=meter')).b.items; assert.equal(p.name, 'LISSAJOUS'); assert.ok(!('created' in p) && !('state' in p));
  r = await w.call('/api/file/' + it.id); assert.deepEqual(r.b, liss); assert.match(r.h.get('content-disposition'), /attachment.*tmeter/); assert.match(r.h.get('content-security-policy'), /sandbox/);
  assert.equal((await w.send('meter', liss, src)).s, 409); await w.decide(it.id, 'remove'); assert.equal((await w.call('/api/items?kind=meter')).b.items.length, 0); assert.equal((await w.call('/api/file/' + it.id)).s, 404); assert.equal((await w.decide(it.id, 'reject')).s, 409);
});
test('theme: cleaned, listed with its colours, names are unique', async () => {
  const w = world(); assert.equal((await w.send('theme', J({ ...sunset, evil: '<script>' }), { author: 'A\u202eb <i>', note: 'x'.repeat(2000) })).s, 201); const [it] = (await w.adm('items')).b.items; assert.equal(it.author, 'A b <i>'); assert.equal(it.note.length, 600);
  await w.decide(it.id, 'approve'); const [p] = (await w.call('/api/items?kind=theme')).b.items; assert.deepEqual(p.theme, clean(sunset)); assert.equal((await w.send('theme', J({ ...sunset, dark: { ...sunset.dark, bg: '#080000' } }))).s, 409);
});
test('refusals', async () => {
  const w = world(), no = async (p, s, re) => { const r = await p; assert.equal(r.s, s, JSON.stringify(r.b)); assert.match(JSON.stringify(r.b), re); }; let n = 0; const ip = () => ({ ip: '2.2.2.' + n++ });
  await no(w.send('meter', bars, src, ip()), 409, /ship with TAU/); await no(w.send('meter', liss.slice(0, -5), src, ip()), 422, /did not pass/); await no(w.send('meter', shift, { source: 'javascript:alert(1)' }, ip()), 400, /https/); await no(w.send('theme', J({ ...sunset, name: 'TAU' }), {}, ip()), 422, /built-in/);
  await no(w.send('theme', J({ ...sunset, dark: { ...sunset.dark, text: '#101010' } }), {}, ip()), 422, /hard to read/); await no(w.send('theme', J({ name: 'OLD', dark: { text_primary: '#FFFFFF' } }), {}, ip()), 422, /TAU 0\.8/); await no(w.send('theme', new Uint8Array(9000), {}, ip()), 413, /too large/); await no(w.send('theme', J([]), {}, ip()), 422, /theme/); await no(w.send('exe', liss, {}, ip()), 400, /file/);
  await no(w.send('meter', liss, { ...src, rights: 'no' }, ip()), 400, /share/); await no(w.call('/api/submit', { method: 'POST', body: new Uint8Array(4300000), ...ip(), headers: { 'content-type': 'multipart/form-data; boundary=x' } }), 413, /4 MiB/); await no(w.send('meter', liss, src, { ...ip(), headers: { origin: 'https://evil.test' } }), 403, /this site/);
  const pot = await w.send('meter', liss, { ...src, website: 'spam' }, ip()); assert.equal(pot.s, 200); assert.equal(w.kv.size, 0); assert.equal((await w.adm('items')).b.items.length, 0); await no(w.call('/api/x'), 404, /nothing/); await no(w.call('/api/items?kind=x'), 400, /kind/);
});
test('limits: five an hour, a full queue, wrong keys', async () => {
  const w = world(); for (let i = 0; i < 5; i++) assert.notEqual((await w.send('theme', J([]))).s, 429); assert.equal((await w.send('theme', J([]))).s, 429); assert.equal((await w.send('theme', J([]), {}, { ip: '9.9.9.9' })).s, 422);
  assert.ok(!JSON.stringify(w.db.prepare('SELECT * FROM hits').all()).includes('1.1.1.1')); for (let i = 0; i < 200; i++) w.db.prepare("INSERT INTO items VALUES (?, 'theme', 'waiting', 'n', '', '', '', '', '', '', '', 1, 1, NULL)").run('q' + i); assert.equal((await w.send('theme', J(sunset), {}, { ip: '8.8.8.8' })).s, 503);
  const bad = () => w.call('/api/admin/items', { ip: '7.7.7.7', headers: { authorization: 'Bearer nope' } }); for (let i = 0; i < 10; i++) assert.equal((await bad()).s, 401); assert.equal((await bad()).s, 429); assert.equal((await w.adm('items')).s, 200);
});
test('no key set, or a short one: closed', async () => { for (const k of [undefined, '', 'short']) { const w = world(k); if (k === undefined) w.db; const r = await w.call('/api/admin/items', { headers: { authorization: 'Bearer ' + (k ?? '') } }); assert.equal(r.s, k === undefined ? 401 : 503); } });
test('a changed stored file cannot be approved; a newer version replaces the older; a rejected file is deleted', async () => {
  const w = world(); await w.send('meter', liss, src); let [it] = (await w.adm('items')).b.items; const keep = w.kv.get(it.id); w.kv.set(it.id, new Uint8Array(3)); assert.equal((await w.decide(it.id, 'approve')).s, 409); w.kv.set(it.id, keep); await w.decide(it.id, 'approve');
  w.db.prepare("INSERT INTO items SELECT 'new', kind, 'waiting', name, author, note, source, licence, '9.0.0', ref, sha256, size, created, NULL FROM items WHERE id = ?").run(it.id); w.kv.set('new', keep); await w.decide('new', 'approve'); const l = (await w.call('/api/items?kind=meter')).b.items; assert.deepEqual(l.map(x => x.version), ['9.0.0']);
  await w.send('meter', shift, src); it = (await w.adm('items')).b.items.find(x => x.state === 'waiting'); await w.decide(it.id, 'reject'); assert.ok(!w.kv.has(it.id));
});
