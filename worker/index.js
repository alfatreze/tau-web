// The site's API: submissions, the public gallery data and the owner's queue. Everything else is static files.
// An uploaded file is only ever read, checked and stored. It is never run here.
import { readPackage, LIMIT } from '../src/card/tmeter.js';
import { problems, unreadable, clean } from '../src/theme/theme.js';
import { needs, NEWEST } from '../src/card/meter-bin.js';
import { sha256 } from '../src/card/bytes.js';
import builtin from '../src/data/builtin-meters.json' with { type: 'json' };

const HOUR = 3600e3, DAY = 24 * HOUR, QUEUE_MAX = 200, THEME_MAX = 8192;
const LIMITS = { submit: [5, HOUR], submitDay: [15, DAY], login: [10, HOUR] };
class Refuse extends Error { constructor(status, message, reasons) { super(message); this.status = status; this.reasons = reasons; } }
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers } });
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const link = v => { const s = text(v, 300); if (!s) return ''; try { const u = new URL(s); if (u.protocol === 'https:' && !u.username && !u.password) return u.href; } catch { /* below */ } throw new Refuse(400, 'The source link must start with https://'); };

/* A visitor is a scrambled code that changes every day; the key for it is deleted after a day, so it cannot be turned back into an address. */
async function visitor(req, env, now) {
  const day = new Date(now).toISOString().slice(0, 10);
  await env.DB.prepare('INSERT OR IGNORE INTO salts (day, salt) VALUES (?, ?)').bind(day, crypto.randomUUID() + crypto.randomUUID()).run();
  const { salt } = await env.DB.prepare('SELECT salt FROM salts WHERE day = ?').bind(day).first();
  return (await sha256(new TextEncoder().encode(salt + (req.headers.get('cf-connecting-ip') || 'local')))).slice(0, 32);
}
async function limit(env, who, what, now) {
  const [max, span] = LIMITS[what];
  const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM hits WHERE who = ? AND what = ? AND at > ?').bind(who, what, now - span).first();
  if (n >= max) throw new Refuse(429, 'That is a lot in a short time. Please try again later.');
}
const hit = (env, who, what, now) => env.DB.batch([env.DB.prepare('INSERT INTO hits (who, what, at) VALUES (?, ?, ?)').bind(who, what, now), env.DB.prepare('DELETE FROM hits WHERE at < ?').bind(now - DAY), env.DB.prepare('DELETE FROM salts WHERE day < ?').bind(new Date(now - DAY).toISOString().slice(0, 10))]);

async function readBody(req, max) {
  if (+(req.headers.get('content-length') || 0) > max) throw new Refuse(413, 'The file is too large. The limit is 4 MiB.');
  const reader = req.body?.getReader(), parts = []; let n = 0; if (!reader) throw new Refuse(400, 'Nothing was sent.');
  for (;;) { const { done, value } = await reader.read(); if (done) break; n += value.length; if (n > max) { reader.cancel().catch(() => {}); throw new Refuse(413, 'The file is too large. The limit is 4 MiB.'); } parts.push(value); }
  return new Response(new Blob(parts), { headers: { 'content-type': req.headers.get('content-type') || '' } });
}
async function submit(req, env, now) {
  const origin = req.headers.get('origin'); if (origin && new URL(origin).host !== new URL(req.url).host) throw new Refuse(403, 'Submissions are accepted from this site only.');
  const who = await visitor(req, env, now); await limit(env, who, 'submit', now); await limit(env, who, 'submitDay', now);
  let form; try { form = await (await readBody(req, LIMIT + 65536)).formData(); } catch (e) { if (e instanceof Refuse) throw e; throw new Refuse(400, 'The form could not be read.'); }
  if (form.get('website')) return json({ ok: true, state: 'waiting' });                 // the field people do not see: a robot filled it in
  const kind = form.get('kind'), file = form.get('file'); if (!['meter', 'theme'].includes(kind) || !file || typeof file === 'string') throw new Refuse(400, 'Choose a file first.');
  if (form.get('rights') !== 'yes') throw new Refuse(400, 'Please confirm that you may share this work.');
  await hit(env, who, 'submit', now); await hit(env, who, 'submitDay', now);
  let bytes = new Uint8Array(await file.arrayBuffer()); const it = { kind, note: text(form.get('note'), 600), source: link(form.get('source')) };
  if (kind === 'meter') {
    const p = await readPackage(bytes); if (!p.ok) throw new Refuse(422, 'The package did not pass the check.', p.why.slice(0, 12).map(w => text(w, 240)));
    if (builtin.includes(p.manifest.id)) throw new Refuse(409, 'This is one of the meters that ship with TAU. A changed version needs an id of its own.');
    const no = needs(p.abi, 0, NEWEST); if (no) throw new Refuse(422, `This meter ${no}.`);
    Object.assign(it, { name: text(p.manifest.name, 23), author: text(p.manifest.author, 60), licence: text(p.manifest.licence, 80), version: p.manifest.version, ref: p.manifest.id });
    if (!it.source) it.source = link(p.manifest.source || p.manifest.homepage || ''); if (!it.source) throw new Refuse(422, 'A meter is code that runs on people\'s devices, so it needs a public link to its source.');
  } else {
    if (bytes.length > THEME_MAX) throw new Refuse(413, 'This is too large to be a theme.');
    let t; try { t = JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new Refuse(422, 'The theme file is not valid JSON.'); }
    const why = problems(t); if (!why.length) why.push(...unreadable(t)); if (why.length) throw new Refuse(422, 'The theme did not pass the check.', why.slice(0, 12).map(w => text(w, 240)));
    bytes = new TextEncoder().encode(JSON.stringify(clean(t))); Object.assign(it, { name: t.name.trim(), author: text(form.get('author'), 60), licence: 'CC0-1.0', version: '', ref: t.name.trim() });
    if (await env.DB.prepare("SELECT 1 FROM items WHERE kind = 'theme' AND state = 'approved' AND name = ?").bind(it.name).first()) throw new Refuse(409, `There already is a theme called ${it.name}. Please give yours another name.`);
  }
  const sha = await sha256(bytes), old = await env.DB.prepare("SELECT state FROM items WHERE sha256 = ? AND state IN ('waiting', 'approved')").bind(sha).first();
  if (old) throw new Refuse(409, old.state === 'approved' ? 'This exact file is already in the gallery.' : 'This exact file is already waiting for review.');
  const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM items WHERE state = 'waiting'").first(); if (n >= QUEUE_MAX) throw new Refuse(503, 'The review queue is full right now. Please try again in a few days.');
  const id = crypto.randomUUID(); await env.FILES.put(id, bytes);
  await env.DB.prepare('INSERT INTO items (id, kind, state, name, author, note, source, licence, version, ref, sha256, size, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(id, kind, 'waiting', it.name, it.author, it.note, it.source, it.licence, it.version, it.ref, sha, bytes.length, now).run();
  return json({ ok: true, state: 'waiting', sha256: sha }, 201);
}
const PUBLIC = 'id, kind, name, author, note, source, licence, version, ref, sha256, size, decided';
async function list(url, env) {
  const kind = url.searchParams.get('kind'); if (!['meter', 'theme'].includes(kind)) throw new Refuse(400, 'Unknown kind.');
  const { results } = await env.DB.prepare(`SELECT ${PUBLIC} FROM items WHERE state = 'approved' AND kind = ? ORDER BY decided DESC LIMIT 200`).bind(kind).all();
  if (kind === 'theme') await Promise.all(results.map(async r => { r.theme = await env.FILES.get(r.id, 'json'); }));
  return json({ items: results.filter(r => r.kind !== 'theme' || r.theme) }, 200, { 'cache-control': 'public, max-age=60' });
}
async function file(id, env, states) {
  const it = await env.DB.prepare('SELECT * FROM items WHERE id = ?').bind(id).first(); if (!it || !states.includes(it.state)) throw new Refuse(404, 'There is no such file.');
  const b = await env.FILES.get(id, 'arrayBuffer'); if (!b) throw new Refuse(404, 'The file is not here yet. Please try again in a minute.');
  const name = it.kind === 'meter' ? `${it.ref}.tmeter` : `${it.name.replace(/[^A-Z0-9_-]+/g, '-').toLowerCase()}.json`;
  return new Response(b, { headers: { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="${name}"`, 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cache-control': 'no-store', 'x-sha256': it.sha256 } });
}
async function admin(req, env, now) {
  if (!env.ADMIN_KEY || env.ADMIN_KEY.length < 16) throw new Refuse(503, 'The review page is closed: no admin key is set yet.');
  const enc = s => new TextEncoder().encode(s), who = await visitor(req, env, now); await limit(env, who, 'login', now);
  const given = await sha256(enc((req.headers.get('authorization') || '').replace(/^Bearer /, ''))), want = await sha256(enc(env.ADMIN_KEY)); let diff = 0;
  for (let i = 0; i < 64; i++) diff |= given.charCodeAt(i) ^ want.charCodeAt(i);
  if (diff) { await hit(env, who, 'login', now); throw new Refuse(401, 'This key is not right.'); }
}
const MOVES = { approve: [['waiting', 'removed', 'rejected'], 'approved'], reject: [['waiting'], 'rejected'], remove: [['approved'], 'removed'] };
async function decide(req, env, now) {
  const { id, action } = await req.json().catch(() => ({})); const [from, to] = MOVES[action] || []; if (!to) throw new Refuse(400, 'Unknown action.');
  const it = await env.DB.prepare('SELECT * FROM items WHERE id = ?').bind(String(id)).first(); if (!it) throw new Refuse(404, 'There is no such item.');
  if (!from.includes(it.state)) throw new Refuse(409, `This item is ${it.state}; it cannot be changed that way.`);
  if (to === 'approved') {                                                              // look at the stored bytes again: what is approved is what was checked
    const b = await env.FILES.get(it.id, 'arrayBuffer'); if (!b || await sha256(new Uint8Array(b)) !== it.sha256) throw new Refuse(409, 'The stored file is missing or changed. It cannot be approved.');
    if (it.kind === 'theme' && await env.DB.prepare("SELECT 1 FROM items WHERE kind = 'theme' AND state = 'approved' AND name = ? AND id <> ?").bind(it.name, it.id).first()) throw new Refuse(409, `Another theme called ${it.name} is already public. Take it down first.`);
  }
  const run = [env.DB.prepare('UPDATE items SET state = ?, decided = ? WHERE id = ?').bind(to, now, it.id)];
  if (to === 'approved' && it.kind === 'meter') run.unshift(env.DB.prepare("UPDATE items SET state = 'replaced', decided = ? WHERE kind = 'meter' AND state = 'approved' AND ref = ? AND id <> ?").bind(now, it.ref, it.id));
  await env.DB.batch(run); if (to === 'rejected') await env.FILES.delete(it.id);
  return json({ ok: true, state: to });
}
async function route(req, env) {
  const url = new URL(req.url), p = url.pathname, now = Date.now(), get = req.method === 'GET', post = req.method === 'POST', m = p.match(/^\/api\/(admin\/)?file\/([0-9a-f-]{36})$/);
  if (p === '/api/items' && get) return list(url, env);
  if (p === '/api/submit' && post) return submit(req, env, now);
  if (p.startsWith('/api/admin/')) {
    await admin(req, env, now);
    if (p === '/api/admin/items' && get) return json({ items: (await env.DB.prepare("SELECT * FROM items ORDER BY state = 'waiting' DESC, created DESC LIMIT 500").all()).results });
    if (m && get) return file(m[2], env, ['waiting', 'approved', 'removed', 'replaced']);
    if (p === '/api/admin/decide' && post) return decide(req, env, now);
  } else if (m && get) return file(m[2], env, ['approved']);
  throw new Refuse(404, 'There is nothing at this address.');
}
export default {
  async fetch(req, env) {
    if (!new URL(req.url).pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try { return await route(req, env); }
    catch (e) { if (e instanceof Refuse) return json({ error: e.message, reasons: e.reasons }, e.status); console.error(e?.stack || e); return json({ error: 'Something went wrong on our side. Please try again.' }, 500); }
  },
};
