// The owner's queue. The key stays in this page's memory only.
import { h, $, api, save, link, kb } from './site/dom.js';
import { player, paint } from './player/live.js';
import { show, NEXT } from './player/views.js';
import { problems, unreadable } from './theme/theme.js';
import { own, wear } from './theme/player.js';
import { readPackage } from './card/tmeter.js';
let key = ''; const auth = () => ({ headers: { authorization: `Bearer ${key}` } });
$('#login').addEventListener('submit', async e => { e.preventDefault(); key = $('#key').value; try { await load(); $('#login').hidden = true; $('#key').value = ''; } catch (err) { $('#login-result').textContent = err.message; } });
async function file(it) { const r = await fetch(`/api/admin/file/${it.id}`, auth()); if (!r.ok) throw new Error('The file is not stored any more.'); return new Uint8Array(await r.arrayBuffer()); }
async function load() {
  const { items } = await api('admin/items', auth()), n = items.filter(i => i.state === 'waiting').length;
  $('#queue').replaceChildren(h('section', {}, h('h2', {}, n ? `${n} waiting` : 'Nothing is waiting'), items.filter(i => i.state === 'waiting').map(x => row(x, items))), h('section', {}, h('h2', {}, 'Earlier'), items.filter(i => i.state !== 'waiting').map(x => row(x, items))));
}
function row(it, items) {
  const canvases = (it.kind === 'theme' ? ['dark', 'light'] : ['meter']).map(() => h('canvas', { width: 400, height: 360 })), msg = h('p', { role: 'status' }), pics = h('div', {}, canvases);
  const same = items.find(o => o.kind === 'meter' && o.ref === it.ref && o.id !== it.id && o.state === 'approved'), warn = it.kind === 'meter' && it.state === 'waiting' && same ? h('p', { class: `notice${same.author === it.author ? '' : ' bad'}` }, `Approving this replaces ${same.name} ${same.version} by ${same.author || 'unknown'}${same.author === it.author ? '.' : '. The author is DIFFERENT.'}`) : null;
  const act = (text, action, sure) => h('button', { type: 'button', class: 'tool', onclick: async () => { if (sure && !confirm(sure)) return; try { await api('admin/decide', { method: 'POST', ...auth(), body: JSON.stringify({ id: it.id, action }) }); await load(); } catch (e) { msg.textContent = e.message; } } }, text);
  const look = async () => { try { const b = await file(it); if (it.kind === 'theme') { const t = JSON.parse(new TextDecoder().decode(b)), why = problems(t); if (why.length) throw new Error(why.join('; ')); const s = await player([], 'next/'); own(s, [t]); show(s, 'nowplaying', NEXT); for (const m of [0, 1]) { wear(s, m, 0); s.run(800); paint(canvases[m], s); } msg.textContent = `${unreadable(t).join('; ') || 'Passes every check.'} ${t.dark.accents.length} accents.`; } else { const p = await readPackage(b); if (!p.ok) throw new Error(p.why.join('; ')); const s = await player([p]); s.meter(BUILTIN_METERS); show(s, 'nowplaying'); s.run(1500); paint(canvases[0], s); msg.textContent = s.state.fault ? 'It stopped with an error in the preview.' : `Passes the package check. Contains: ${[...p.files.keys()].join(', ')}`; } } catch (e) { msg.textContent = e.message; } };
  const el = h('article', { class: 'queue-item' }, pics, h('div', {}, h('h3', {}, `${it.name}${it.version ? ' ' + it.version : ''}`), warn, h('dl', {}, [['Kind', it.kind], ['State', it.state], ['Author', it.author || 'not given'], ['Licence', it.licence], ['Source', it.source ? link(it.source, it.source) : 'none'], ['Note', it.note || 'none'], ['Sent', new Date(it.created).toLocaleString()], ['Size', kb(it.size)], ['SHA-256', it.sha256], ['Id', it.ref]].flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])), msg,
    h('div', { class: 'row' }, it.state === 'waiting' ? [act('Approve', 'approve'), act('Reject', 'reject', `Reject ${it.name}? Its file is deleted.`)] : it.state === 'approved' ? act('Take down', 'remove', `Take ${it.name} off the site?`) : it.state === 'removed' ? act('Put back', 'approve') : null, it.state === 'rejected' ? null : h('button', { type: 'button', class: 'tool', onclick: async () => { try { save(it.kind === 'meter' ? `${it.ref}.tmeter` : `${it.name}.json`, await file(it)); } catch (e) { msg.textContent = e.message; } } }, 'Download file'))));
  if (it.state !== 'rejected') new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); look(); } }).observe(el); return el;
}
const BUILTIN_METERS = 7;
