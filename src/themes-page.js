import { h, $, api, save, problemsList } from './site/dom.js';
import { player, paint } from './player/live.js';
import { show } from './player/views.js';
import { accents } from './site/accents.js';
import { BUILTIN, MAX_THEMES, previewFile, problems, clean, toCode } from './card/themes.js';
import { install } from './site/installer.js';
import { submitForm } from './site/submit.js';
import starters from './data/starter-themes.json' with { type: 'json' };

let accent = 1, s, busy; const cards = [], picked = new Map(), bar = $('#picks');
const text = t => JSON.stringify(clean(t), null, 1) + '\n', fileName = t => `${t.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
function draw(c) { s.themes(previewFile(c.theme)); for (const m of [0, 1]) { s.theme(BUILTIN.length, m, accent); s.run(700); paint(c.canvas[m], s); } }
async function drawAll() { if (!s) { s = await player(); show(s, 'nowplaying'); s.run(1500); } const mine = busy = {}; for (const c of cards) { if (busy !== mine) return; draw(c); await new Promise(r => setTimeout(r)); } }
function pick(t, on) {
  if (on && picked.size >= MAX_THEMES) return false; on ? picked.set(t.name, t) : picked.delete(t.name); bar.hidden = !picked.size; $('#picks-text').textContent = `${[...picked.keys()].join(', ')} (${picked.size} of ${MAX_THEMES})`;
  for (const c of cards) if (c.box) { c.box.checked = picked.get(c.theme.name) === c.theme; c.box.disabled = !c.box.checked && (picked.size >= MAX_THEMES || picked.has(c.theme.name)); c.el.classList.toggle('is-picked', c.box.checked); } return true;
}
function add(theme, { by, note, builtin }) {
  const c = { theme, canvas: ['dark', 'light'].map(p => h('canvas', { width: 400, height: 360, role: 'img', 'aria-label': `${theme.name}, ${p}` })) };
  c.box = builtin ? null : h('input', { type: 'checkbox', onchange: e => pick(theme, e.target.checked) });
  c.el = h('li', { class: 'card' }, h('div', { class: 'pair' }, c.canvas), h('div', { class: 'copy' }, h('h3', {}, theme.name), note ? h('p', {}, note) : null, h('p', { class: 'tag' }, by)), h('div', { class: 'row' }, c.box ? h('label', { class: 'check' }, c.box, 'Pick') : null, h('a', { class: 'text-link', href: `./theme-editor.html#t=${toCode(theme)}` }, 'Edit a copy'), builtin ? null : h('button', { type: 'button', class: 'text-link', onclick: () => save(fileName(theme), text(theme), 'application/json') }, 'Download')));
  cards.push(c); $('#gallery').append(c.el);
}
accents($('#accents'), 1, i => { accent = i; drawAll(); });
$('#install').addEventListener('click', () => install({ kind: 'themes', themes: [...picked.values()] })); $('#unpick').addEventListener('click', () => { for (const t of [...picked.values()]) pick(t, false); });
for (const t of BUILTIN) add(t, { by: 'Built in', builtin: true }); for (const t of starters) add(t, { by: 'by Tau' });
const status = $('#gallery-status'), noPreview = () => { status.textContent = 'The previews could not be loaded. Downloads still work.'; };
const first = drawAll().catch(noPreview);
api('items?kind=theme').then(async ({ items }) => { status.textContent = ''; for (const it of items) if (!problems(it.theme).length) add(it.theme, { by: `by ${it.author || 'an unnamed listener'}`, note: it.note }); await first; if (items.length) await drawAll(); }).catch(e => { status.textContent = `The community themes could not be loaded. ${e.message}`; });

const form = $('#submit-form'), out = $('#file-result'); let mine;
form.elements.pick.addEventListener('change', async e => { mine = undefined; out.replaceChildren(); const f = e.target.files[0]; if (!f) return; let t; try { if (f.size > 8192) throw 0; t = JSON.parse(await f.text()); } catch { return out.replaceChildren(problemsList('This is not a theme file.')); } const why = problems(t); if (why.length) return out.replaceChildren(problemsList('This theme cannot be submitted yet.', why)); mine = clean(t); out.replaceChildren(h('p', { class: 'notice good' }, `${mine.name} passed every check.`)); });
form.addEventListener('sent', () => { mine = undefined; out.replaceChildren(); });
submitForm(form, async () => { if (!mine) throw new Error('Choose a theme file that passes the check first.'); return { kind: 'theme', file: new Blob([text(mine)]) }; });
