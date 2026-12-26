import { h, $, api, save, problemsList } from './site/dom.js';
import { player, paint } from './player/live.js';
import { show } from './player/views.js';
import { BUILTIN, POLS, problems, unreadable, clean, text, fileName, toCode } from './theme/theme.js';
import { own, wear } from './theme/player.js';
import { submitForm } from './site/submit.js';
import { installTheme, manageThemes } from './site/installer.js';

let s; const status = $('#gallery-status');
function draw(c) { if (!s) return; const at = BUILTIN.indexOf(c.theme); if (at < 0) own(s, [c.theme]); for (const m of [0, 1]) { if (at < 0) wear(s, m, c.accent); else s.theme(at, m, c.accent); s.run(700); paint(c.canvas[m], s); } }
function add(list, theme, { by, note }) {
  const built = BUILTIN.includes(theme), c = { theme, accent: 0, canvas: POLS.map(p => h('canvas', { width: 400, height: 360, role: 'img', 'aria-label': `${theme.name}, ${p}` })) }, n = theme.dark.accents.length;
  const dots = theme.dark.accents.map((a, i) => h('button', { type: 'button', title: theme.names?.[i], 'aria-label': `Accent ${i + 1} of ${n}${theme.names ? `, ${theme.names[i]}` : ''}`, 'aria-pressed': String(!i), style: `background: linear-gradient(90deg, ${a} 50%, ${theme.light.accents[i]} 50%)`, onclick: () => { c.accent = i; dots.forEach((d, j) => d.setAttribute('aria-pressed', String(i === j))); draw(c); } }));
  const el = h('li', { class: 'card' }, h('div', { class: 'pair' }, c.canvas), h('div', { class: 'copy' }, h('h3', {}, theme.name), note ? h('p', {}, note) : null, by ? h('p', { class: 'tag' }, by) : null, h('div', { class: 'accents', role: 'group', 'aria-label': `Accents of ${theme.name}` }, dots)),
    h('div', { class: 'row' }, h('a', { class: 'text-link', href: './theme-editor.html#' + (built ? `from=${encodeURIComponent(theme.name)}` : `t=${toCode(theme)}`) }, 'Edit a copy'), built ? null : h('button', { type: 'button', class: 'text-link', onclick: () => installTheme(theme) }, 'Put on your Pocket'), built ? null : h('button', { type: 'button', class: 'text-link', onclick: () => save(fileName(theme), text(theme), 'application/json') }, 'Download')));
  list.append(el); return c;
}
const cap = t => t[0].toUpperCase() + t.slice(1), cards = BUILTIN.map(t => add($('#gallery'), t, { note: cap(t.about) }));
const step = () => new Promise(r => setTimeout(r)), first = player().then(async p => { s = p; show(s, 'nowplaying'); s.run(1500); for (const c of cards) { draw(c); await step(); } }).catch(() => { $('#preview-status').textContent = 'The previews could not be loaded. Please reload the page.'; });
api('items?kind=theme').then(async ({ items }) => { const good = items.filter(it => !problems(it.theme).length), made = good.map(it => add($('#community'), it.theme, { by: `by ${it.author || 'an unnamed listener'}`, note: it.note })); status.textContent = made.length ? '' : 'Nothing here yet. Yours could be the first.'; await first; for (const c of made) { draw(c); await step(); } }).catch(e => { status.textContent = `The community themes could not be loaded. ${e.message}`; });

const form = $('#submit-form'), out = $('#file-result'); let mine;
form.elements.pick.addEventListener('change', async e => { mine = undefined; out.replaceChildren(); const f = e.target.files[0]; if (!f) return; let t; try { if (f.size > 8192) throw 0; t = JSON.parse(await f.text()); } catch { return out.replaceChildren(problemsList('This is not a theme file.')); } const why = problems(t); if (!why.length) why.push(...unreadable(t)); if (why.length) return out.replaceChildren(problemsList('This theme cannot be submitted yet.', why)); mine = clean(t); out.replaceChildren(h('p', { class: 'notice good' }, `${mine.name} passed every check.`)); });
form.addEventListener('sent', () => { mine = undefined; out.replaceChildren(); });
submitForm(form, async () => { if (!mine) throw new Error('Choose a theme file that passes the check first.'); return { kind: 'theme', file: new Blob([text(mine)]) }; });
$('#mine').addEventListener('click', () => manageThemes(t => { location.href = './theme-editor.html' + location.search + '#t=' + toCode(t); }));
