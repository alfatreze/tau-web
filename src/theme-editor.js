import { h, $, save, problemsList } from './site/dom.js';
import { player, paint, Live, pad, calm, closeUp } from './player/live.js';
import { SCREENS, show } from './player/views.js';
import { accents } from './site/accents.js';
import { BUILTIN, POLS, ROLE_KEYS, PALETTE, checks, problems, suggest, label, snap, toHex, clean, toCode, fromCode, previewFile, parseAssets, accentOf } from './card/themes.js';
import { install } from './site/installer.js';
import { submitForm } from './site/submit.js';
import starters from './data/starter-themes.json' with { type: 'json' };
import use from './data/role-use.json' with { type: 'json' };

const KEY = 'tau-theme-draft', GROUPS = [['Screen', ['bg_bottom', 'surface', 'surface_track', 'chrome']], ['Text', ['text_primary', 'text_secondary', 'on_accent', 'faint']], ['Full-screen meter', ['fs_track', 'fs_red']], ['Colours for meters', ['ok', 'warn', 'danger', 'error', 'base', 'pill']], ['Loading screen', ['splash_bg', 'splash_bar']]];
const NOTE = { fs_red: 'Progress bar while paused in the full-screen meter', splash_bg: 'Kept in the file; the current player does not use it', splash_bar: 'Kept in the file; the current player does not use it' }, names = Object.fromEntries([...SCREENS, { id: 'vu', name: 'VU Master' }].map(x => [x.id, x.name]));
const where = k => NOTE[k] || (!use[k].length ? 'Only in meters whose settings use it' : use[k].length > 8 ? 'Every screen' : use[k].map(x => names[x]).join(', '));
const copy = t => JSON.parse(JSON.stringify(t)), fresh = t => ({ ...clean(t), name: BUILTIN.some(b => b.name === t.name) ? 'MY THEME' : t.name }), good = t => { try { previewFile(t); return ROLE_KEYS.every(k => POLS.every(p => /^#[0-9a-f]{6}$/i.test(t[p][k]))); } catch { return false; } };
function first() { const m = location.hash.match(/^#t=([\w-]+)$/); if (m) try { const t = fresh(fromCode(m[1])); history.replaceState(null, '', location.pathname + location.search); return [t, 'Opened from a link.']; } catch { return [fresh(BUILTIN[0]), 'This link is damaged, so here is a new theme.']; } try { const t = JSON.parse(localStorage.getItem(KEY)); if (t && good(t)) return [t, 'Your last work is back.']; } catch { /* start new */ } return [fresh(BUILTIN[0]), '']; }
let [t, hello] = first(), pol = 0, accent = 1, s, strip, undo = [], redo = [], held = null, timer;
const live = new Live($('#screen')), picked = $('#picked'), rows = {}, finish = $('#finish-result'); pad(live, $('#pad')); if (hello) picked.textContent = hello;

const SETTLE = 640;      // the player fades the cover in again after a change of colours; let it finish
const shown = x => previewFile({ ...x, name: problems(x).some(w => /name/i.test(w)) ? 'MY THEME' : x.name });
const put = (p, x, a = accent, m = pol) => { p.themes(shown(x)); p.theme(BUILTIN.length, m, a); p.step(0); p.step(0); };
function refresh() {
  for (const k of ROLE_KEYS) { const c = toHex(snap(t[POLS[pol]][k])), r = rows[k]; r.colour.value = c.toLowerCase(); if (document.activeElement !== r.text) r.text.value = c; }
  if (document.activeElement !== $('#name')) $('#name').value = t.name; $('#undo').disabled = !undo.length; $('#redo').disabled = !redo.length;
  const bad = checks(t).filter(c => !c.ok), box = $('#checks');
  box.replaceChildren(bad.length ? h('ul', { class: 'checks', 'aria-label': 'Hard to read' }, bad.map(c => { const fix = suggest(t, c), on = c.fg === 'accent' ? `The accent ${c.accent} on ${label(c.against)}` : `${label(c.fg)[0].toUpperCase() + label(c.fg).slice(1)} on ${label(c.against)}`; return h('li', {}, h('span', {}, `${on} is hard to read in ${c.pol}: ${c.ratio.toFixed(1)}, needs ${c.need}.`), fix ? h('button', { type: 'button', class: 'tool', onclick: () => { if (pol !== POLS.indexOf(c.pol)) side(POLS.indexOf(c.pol)); change(x => { x[c.pol][fix.role] = fix.value; }); find(fix.role); } }, `Fix (${fix.value})`) : null); })) : h('p', { class: 'notice good' }, 'Passes every contrast rule, in dark and light. A very dark accent, such as Black, stays hard to see in dark mode with any theme.'));
  if (s) { put(s, t); s.run(SETTLE); live.draw(); } clearTimeout(timer); timer = setTimeout(thumbs, 220); try { localStorage.setItem(KEY, JSON.stringify(t)); } catch { /* private window */ }
}
function change(f) { undo.push(copy(t)); if (undo.length > 200) undo.shift(); redo = []; f(t); refresh(); }
const back = (from, to) => { if (!from.length) return; to.push(copy(t)); t = from.pop(); refresh(); };
function side(i) { pol = i; for (const b of document.querySelectorAll('[data-pol]')) b.setAttribute('aria-pressed', String(+b.dataset.pol === i)); refresh(); }
function find(k) { for (const [n, r] of Object.entries(rows)) r.el.classList.toggle('is-found', n === k); if (k) rows[k].el.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' }); }
const pics = SCREENS.map(x => ({ ...x, canvas: h('canvas', { width: 400, height: 360, 'aria-hidden': 'true' }) }));
async function thumbs() { if (!strip) return; const run = thumbs.run = {}; for (const x of pics) { if (thumbs.run !== run) return; show(strip, x.id); put(strip, t); strip.run(SETTLE); paint(x.canvas, strip); await new Promise(r => setTimeout(r)); } }

for (const [title, keys] of GROUPS) $('#roles').append(h('h3', {}, title), ...keys.map(k => {
  const name = label(k)[0].toUpperCase() + label(k).slice(1), set = v => { t[POLS[pol]][k] = toHex(snap(v)); refresh(); };
  const colour = h('input', { type: 'color', 'aria-label': name, oninput: e => { held ??= copy(t); set(e.target.value); }, onchange: () => { if (held) { undo.push(held); redo = []; held = null; refresh(); } } });
  const text = h('input', { type: 'text', 'aria-label': `${name}, as a code`, maxlength: '7', spellcheck: 'false', onchange: e => { const m = e.target.value.trim().match(/^#?([0-9a-f]{6})$/i); if (m) change(x => { x[POLS[pol]][k] = toHex(snap(m[1])); }); text.value = toHex(snap(t[POLS[pol]][k])); } });
  const el = h('div', { class: 'role' }, colour, h('div', {}, h('strong', {}, name), h('small', {}, where(k))), text); rows[k] = { el, colour, text }; return el;
}), title === 'Loading screen' ? h('details', { class: 'small' }, h('summary', {}, 'Background brightness'), h('p', {}, 'Theme files also hold a brightness for the background. The current player ignores it, so there is nothing to see here. It is kept as it was in the theme you started from.')) : '');
$('#strip').append(...pics.map(x => h('li', {}, h('button', { type: 'button', onclick: () => { if (!s) return; show(s, x.id); put(s, t); s.run(SETTLE); live.draw(); live.wake(); $('.stage').scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' }); } }, x.canvas, h('span', {}, x.name)))));
for (const b of document.querySelectorAll('[data-pol]')) b.addEventListener('click', () => side(+b.dataset.pol));
accents($('#accents'), 1, i => { accent = i; refresh(); });
const all = [...BUILTIN, ...starters]; $('#start').append(h('option', { value: '' }, 'Choose…'), ...all.map((x, i) => h('option', { value: String(i) }, x.name))); $('#start').addEventListener('change', e => { const x = all[e.target.value]; if (x) change(() => { t = fresh(x); }); e.target.value = ''; });
$('#name').addEventListener('change', e => { const v = e.target.value.toUpperCase().replace(/[^A-Z0-9 _-]/g, '').trim().slice(0, 15) || 'MY THEME'; e.target.value = v; if (v !== t.name) change(x => { x.name = v; }); });
$('#undo').addEventListener('click', () => back(undo, redo)); $('#redo').addEventListener('click', () => back(redo, undo));
addEventListener('keydown', e => { if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || /^(text|textarea)$/.test(e.target.type || '')) return; e.preventDefault(); e.shiftKey ? back(redo, undo) : back(undo, redo); });
closeUp($('#close'), $('.pocket'));
const motion = $('#motion'), says = () => { motion.textContent = live.wanted ? 'Pause' : 'Play'; }; says(); motion.addEventListener('click', () => { live.play(!live.wanted); says(); });

/* Which colour is under this spot? Change one at a time in the real player and see whether the pixel changes. */
$('#screen').addEventListener('click', e => {
  if (!s) return; const r = e.target.getBoundingClientRect(), x = Math.min(399, Math.max(0, (e.clientX - r.left) / r.width * 400 | 0)), y = Math.min(359, Math.max(0, (e.clientY - r.top) / r.height * 360 | 0)), i = y * 400 + x, was = s.raw()[i], p = POLS[pol], hits = [];
  for (const k of ROLE_KEYS) { const n = copy(t); n[p][k] = toHex(snap(n[p][k]) ^ 0x8410); put(s, n); const v = s.raw()[i]; if (v !== was) hits.push({ k, exact: was === snap(t[p][k]) }); }
  put(s, t, (accent + 7) % PALETTE.length); const byAccent = s.raw()[i] !== was; put(s, t); s.run(SETTLE); live.draw(); const hit = hits.find(q => q.exact) || (byAccent && was === accentOf(PALETTE[accent].color, p) ? null : hits[0]);
  find(hit?.k); picked.textContent = hit ? `This is the ${label(hit.k)}${byAccent ? ', tinted by the accent' : ''}.` : byAccent ? `This is the accent, ${PALETTE[accent].name}. It is chosen on the Pocket.` : 'No theme colour is used here. Meters can bring colours of their own, and the cover is a picture.'; if (hit) rows[hit.k].colour.focus({ preventScroll: true });
});

const ready = () => { const why = problems(t); if (why.length) { finish.replaceChildren(problemsList('A few things to fix first.', why)); return false; } finish.replaceChildren(); return true; }, text = () => JSON.stringify(clean(t), null, 1) + '\n';
$('#install').addEventListener('click', () => { if (ready()) install({ kind: 'themes', themes: [clean(t)] }); });
$('#save').addEventListener('click', () => save(`${t.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`, text(), 'application/json'));
$('#share').addEventListener('click', async () => { const u = `${location.origin}${location.pathname}#t=${toCode(clean(t))}`; try { await navigator.clipboard.writeText(u); finish.replaceChildren(h('p', { class: 'notice good' }, 'Link copied. It holds the whole theme; nothing is stored here.')); } catch { finish.replaceChildren(h('label', {}, 'Copy this link:', h('input', { type: 'text', value: u, readonly: true, onfocus: e => e.target.select() }))); } });
$('#open').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return; try { if (f.size > 65536) throw 0; const b = new Uint8Array(await f.arrayBuffer()), list = f.name.endsWith('.bin') ? parseAssets(b).themes : [JSON.parse(new TextDecoder().decode(b))]; if (!list.length || !good(list[0])) throw 0;
    const use = x => { change(() => { t = fresh(x); }); finish.replaceChildren(h('p', { class: 'notice good' }, `${x.name} is open.`)); }; if (list.length === 1) use(list[0]); else finish.replaceChildren(h('p', {}, 'Which theme?'), h('div', { class: 'row' }, list.map(x => h('button', { type: 'button', class: 'tool', onclick: () => use(x) }, x.name))));
  } catch { finish.replaceChildren(problemsList('This is not a theme file that can be opened.')); } e.target.value = '';
});
submitForm($('#submit-form'), async () => { const why = problems(t); if (why.length) throw Object.assign(new Error('A few things to fix first.'), { reasons: why }); return { kind: 'theme', file: new Blob([text()]) }; });
refresh();
player().then(async p => { s = p; show(s, 'nowplaying'); s.run(1200); put(s, t); s.run(SETTLE); live.set(s); $('#screen-status').textContent = ''; strip = await player(); strip.run(1200); thumbs(); }).catch(() => { $('#screen-status').textContent = 'The preview could not be loaded. Please reload the page.'; });
