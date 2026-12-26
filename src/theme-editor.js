import { h, $, save, problemsList } from './site/dom.js';
import { player, paint, Live, pad, calm, closeUp } from './player/live.js';
import { SCREENS, show } from './player/views.js';
import { BUILTIN, POLS, ACC_MAX, NAME_MAX, problems, unreadable, clean, nameOf, snap, toHex, text, fileName, toCode, fromCode } from './theme/theme.js';
import { own, wear, copyOf, suggest } from './theme/player.js';
import { submitForm } from './site/submit.js';
import { installTheme, manageThemes } from './site/installer.js';

const KEY = 'tau-theme-draft-09', SETTLE = 640;      // the player fades the cover in again after a change of colours; let it finish
/* the colours one can edit: [key in the theme, place in a list, name, where it shows] */
const GROUPS = [['Screen', [['bg', null, 'Background', 'Behind everything'], ['text', null, 'Text', 'Titles and lists. The quieter text is mixed from this and the background']]], ['Footer', [['chrome', null, 'Footer', 'The bar at the bottom'], ['onchrome', null, 'Footer text', 'Icons and words on it']]],
  ['Meters', [['zones', 0, 'Low', 'Quiet, in meters with level colours such as VU Master'], ['zones', 1, 'Middle', 'Getting loud'], ['zones', 2, 'High', 'Loud; also used for warnings']]]];
const copy = t => structuredClone(t), id = (k, n) => n == null ? k : k + n;
let t, pol = 0, accent = 0, s, strip, undo = [], redo = [], held = null, timer;
const live = new Live($('#screen')), picked = $('#picked'), rows = {}, finish = $('#finish-result'); pad(live, $('#pad'));
const get = (k, n, x = t, p = pol) => n == null ? x[POLS[p]][k] : x[POLS[p]][k][n], put = (k, n, v, x = t, p = pol) => { if (n == null) x[POLS[p]][k] = v; else x[POLS[p]][k][n] = v; };
const dress = (p, x, a = accent) => { own(p, [x]); wear(p, pol, a); };

const named = x => ({ ...x, name: BUILTIN.some(b => b.name === x.name) || nameOf(x.name) !== x.name || !x.name ? 'MY THEME' : x.name });
function mine() {
  const m = location.hash.match(/^#(t|from)=(.+)$/);
  if (m) { history.replaceState(null, '', location.pathname + location.search); const i = m[1] === 'from' ? BUILTIN.findIndex(b => b.name === decodeURIComponent(m[2])) : -1; if (i >= 0) return [named(copyOf(s, i)), `A copy of ${BUILTIN[i].name}.`]; try { return [named(fromCode(m[2])), 'Opened from a link.']; } catch { return [copyOf(s, 0), 'This link does not hold a theme for TAU 0.9, so here is a new one.']; } }
  try { const x = JSON.parse(localStorage.getItem(KEY)); if (x && !problems(x).length) return [x, 'Your last work is back.']; } catch { /* start new */ } return [copyOf(s, 0), ''];
}
function refresh() {
  accent = Math.min(accent, t.dark.accents.length - 1); const n = t.dark.accents.length;
  for (const r of Object.values(rows)) { const at = r.n === 'accent' ? accent : r.n, c = get(r.k, at); r.colour.value = c.toLowerCase(); if (document.activeElement !== r.text) r.text.value = c; }
  $('#accents').replaceChildren(...t[POLS[pol]].accents.map((c, i) => h('button', { type: 'button', style: `background:${c}`, 'aria-label': `Accent ${i + 1} of ${n}, ${c}`, 'aria-pressed': String(i === accent), onclick: () => { accent = i; refresh(); $('#accents').children[i].focus({ preventScroll: true }); } })));
  rows.accents.name.textContent = `Accent ${accent + 1} of ${n}`; $('#acc-add').disabled = n >= ACC_MAX; $('#acc-remove').disabled = n < 2; $('#acc-left').disabled = !accent; $('#acc-right').disabled = accent === n - 1;
  $('#covers').value = !t.flags.includes('art') ? '' : t.flags.includes('art4') ? 'art4' : 'art'; if (document.activeElement !== $('#name')) $('#name').value = t.name; $('#undo').disabled = !undo.length; $('#redo').disabled = !redo.length;
  dress(s, t); advise(); s.run(SETTLE); live.draw(); clearTimeout(timer); timer = setTimeout(thumbs, 220); try { localStorage.setItem(KEY, JSON.stringify(t)); } catch { /* private window */ }
}
/* The player's own advice, for both modes: a pick it finds hard to read, and the colour it would take instead. */
function advise() {
  const bad = []; for (const p of [0, 1]) for (const [k, n, name] of [['text', null, 'The text'], ['onchrome', null, 'The footer text'], ...t.dark.accents.map((_, i) => ['accents', i, `Accent ${i + 1}`]), ...[0, 1, 2].map(i => ['zones', i, `The ${['low', 'middle', 'high'][i]} meter colour`])]) { const now = snap(get(k, n, t, p)), v = suggest(s, p, k, n ?? 0); if (v !== now) bad.push({ p, k, n, name, v: toHex(v) }); }
  const fix = b => change(x => put(b.k, b.n, b.v, x, b.p));
  $('#checks').replaceChildren(bad.length ? h('ul', { class: 'checks', 'aria-label': 'Hard to read' }, bad.map(b => h('li', {}, h('span', {}, `${b.name} is hard to see in ${POLS[b.p]}.`), h('button', { type: 'button', class: 'tool', onclick: () => { if (b.k === 'accents') accent = b.n; if (pol !== b.p) side(b.p); fix(b); } }, h('i', { class: 'dot', style: `background:${b.v}` }), `Use ${b.v}`))), bad.length > 1 ? h('li', {}, h('span', {}, 'The player only advises: it draws your colours as you pick them.'), h('button', { type: 'button', class: 'tool', onclick: () => change(x => { for (const b of bad) put(b.k, b.n, b.v, x, b.p); }) }, 'Use all')) : null) : h('p', { class: 'notice good' }, 'Everything is easy to read, in dark and light.'));
}
function change(f) { undo.push(copy(t)); if (undo.length > 200) undo.shift(); redo = []; f(t); refresh(); }
const back = (from, to) => { if (!from.length) return; to.push(copy(t)); t = from.pop(); refresh(); };
function side(i) { pol = i; for (const b of document.querySelectorAll('[data-pol]')) b.setAttribute('aria-pressed', String(+b.dataset.pol === i)); if (t) refresh(); }
function find(key) { for (const [n, r] of Object.entries(rows)) r.el.classList.toggle('is-found', n === key); if (key) rows[key].el.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' }); }
const pics = SCREENS.map(x => ({ ...x, canvas: h('canvas', { width: 400, height: 360, 'aria-hidden': 'true' }) }));
async function thumbs() { if (!strip) return; const run = thumbs.run = {}; for (const x of pics) { if (thumbs.run !== run) return; dress(strip, t); show(strip, x.id); strip.run(SETTLE); paint(x.canvas, strip); await new Promise(r => setTimeout(r)); } }

function row(k, n, name, where) {
  const at = () => n === 'accent' ? accent : n, title = h('strong', {}, name), set = v => { put(k, at(), toHex(snap(v))); refresh(); };
  const colour = h('input', { type: 'color', 'aria-label': name, oninput: e => { held ??= copy(t); set(e.target.value); }, onchange: () => { if (held) { undo.push(held); redo = []; held = null; refresh(); } } });
  const code = h('input', { type: 'text', 'aria-label': `${name}, as a code`, maxlength: '7', spellcheck: 'false', onchange: e => { const m = e.target.value.trim().match(/^#?([0-9a-f]{6})$/i); if (m) change(x => put(k, at(), toHex(snap('#' + m[1])), x)); code.value = get(k, at()); } });
  const el = h('div', { class: 'role' }, colour, h('div', {}, title, h('small', {}, where)), code); rows[n === 'accent' ? k : id(k, n)] = { el, colour, text: code, name: title, k, n }; return el;
}
for (const [title, list] of GROUPS) { $('#roles').append(h('h3', {}, title), ...list.map(x => row(...x))); }
$('#accent-row').append(row('accents', 'accent', 'Accent', 'Selection, bars and icons'));
const both = f => change(x => { for (const p of POLS) f(x[p].accents); });
$('#acc-add').addEventListener('click', () => { both(a => a.splice(accent + 1, 0, a[accent])); accent++; refresh(); });
$('#acc-remove').addEventListener('click', () => both(a => a.splice(accent, 1)));
for (const [name, d] of [['left', -1], ['right', 1]]) $(`#acc-${name}`).addEventListener('click', () => { const to = accent + d; both(a => a.splice(to, 0, a.splice(accent, 1)[0])); accent = to; refresh(); });
$('#covers').addEventListener('change', e => { const v = e.target.value; change(x => { x.flags = x.flags.filter(f => !f.startsWith('art')); if (v) x.flags.push('art'); if (v === 'art4') x.flags.push('art4'); }); });
$('#strip').append(...pics.map(x => h('li', {}, h('button', { type: 'button', onclick: () => { if (!s) return; show(s, x.id); s.run(SETTLE); live.draw(); live.wake(); $('.stage').scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' }); } }, x.canvas, h('span', {}, x.name)))));
for (const b of document.querySelectorAll('[data-pol]')) b.addEventListener('click', () => side(+b.dataset.pol));
$('#start').append(h('option', { value: '' }, 'Choose…'), ...BUILTIN.map((x, i) => h('option', { value: String(i) }, x.name))); $('#start').addEventListener('change', e => { const i = e.target.value; e.target.value = ''; if (i !== '') { accent = 0; change(() => { t = { ...copyOf(s, +i), name: t.name }; }); } });
$('#name').maxLength = NAME_MAX; $('#name').addEventListener('change', e => { const v = nameOf(e.target.value) || 'MY THEME'; e.target.value = v; if (v !== t.name) change(x => { x.name = v; }); });
$('#undo').addEventListener('click', () => back(undo, redo)); $('#redo').addEventListener('click', () => back(redo, undo));
addEventListener('keydown', e => { if (!t || !(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || /^(text|textarea)$/.test(e.target.type || '')) return; e.preventDefault(); e.shiftKey ? back(redo, undo) : back(undo, redo); });
closeUp($('#close'), $('.pocket'));
const motion = $('#motion'), says = () => { motion.textContent = live.wanted ? 'Pause' : 'Play'; }; says(); motion.addEventListener('click', () => { live.play(!live.wanted); says(); });

/* Which colour is under this spot? Change one at a time in the real player and see whether the pixel changes. */
$('#screen').addEventListener('click', e => {
  if (!t) return; const r = e.target.getBoundingClientRect(), x = Math.min(399, Math.max(0, (e.clientX - r.left) / r.width * 400 | 0)), y = Math.min(359, Math.max(0, (e.clientY - r.top) / r.height * 360 | 0)), i = y * 400 + x, was = s.raw()[i], hits = [];
  for (const [key, q] of Object.entries(rows)) { const at = q.n === 'accent' ? accent : q.n, n = copy(t), c = snap(get(q.k, at)); put(q.k, at, toHex(c ^ 0x8410), n); dress(s, n); if (s.raw()[i] !== was) hits.push({ key, exact: was === c }); }
  dress(s, t); s.run(SETTLE); live.draw(); const hit = hits.find(q => q.exact) || hits[0], name = hit && rows[hit.key].name.textContent;
  find(hit?.key); picked.textContent = !hit ? 'No theme colour is used here. Covers are pictures, and meters can bring colours of their own.' : hit.exact ? `This is: ${name}.` : `This is mixed from: ${hits.map(q => rows[q.key].name.textContent).join(', ')}.`; if (hit) rows[hit.key].colour.focus({ preventScroll: true });
});

const ready = () => { const why = t ? problems(t) : ['The editor is still loading']; if (why.length) { finish.replaceChildren(problemsList('A few things to fix first.', why)); return false; } finish.replaceChildren(); return true; };
$('#to-card').addEventListener('click', () => { if (ready()) installTheme(t); });
$('#mine').addEventListener('click', () => manageThemes(x => { if (!t) return; accent = 0; change(() => { t = named(x); }); picked.textContent = `${t.name} from your card is open. Undo brings back what you had.`; scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' }); }));
$('#save').addEventListener('click', () => { if (ready()) save(fileName(t), text(t), 'application/json'); });
$('#share').addEventListener('click', async () => { if (!ready()) return; const u = `${location.origin}${location.pathname}#t=${toCode(clean(t))}`; try { await navigator.clipboard.writeText(u); finish.replaceChildren(h('p', { class: 'notice good' }, 'Link copied. It holds the whole theme; nothing is stored here.')); } catch { finish.replaceChildren(h('label', {}, 'Copy this link:', h('input', { type: 'text', value: u, readonly: true, onfocus: e => e.target.select() }))); } });
$('#open').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f || !t) return; try { if (f.size > 8192) throw 0; const x = JSON.parse(await f.text()), why = problems(x); if (why.length) finish.replaceChildren(problemsList('This theme cannot be opened.', why)); else { accent = 0; change(() => { t = clean(x); }); finish.replaceChildren(h('p', { class: 'notice good' }, `${x.name} is open.`)); } } catch { finish.replaceChildren(problemsList('This is not a theme file.')); } e.target.value = '';
});
submitForm($('#submit-form'), async () => { const why = t ? problems(t) : ['The editor is still loading']; if (!why.length) why.push(...unreadable(t)); if (why.length) throw Object.assign(new Error('A few things to fix first.'), { reasons: why }); return { kind: 'theme', file: new Blob([text(t)]) }; });
player().then(async p => { s = p; show(s, 'nowplaying'); s.run(1200); let hello; [t, hello] = mine(); if (hello) picked.textContent = hello; refresh(); live.set(s); $('#screen-status').textContent = ''; strip = await player(); strip.run(1200); thumbs(); }).catch(() => { $('#screen-status').textContent = 'The preview could not be loaded. Please reload the page.'; });
