// The windows that work on a card: TAU itself, meters, and the listener's own themes. Choose the card, see what would change, write, done.
import { h, save } from './dom.js';
import { supported, choose, reopen, apply, explain, Card, CardError, COMMON, USER } from '../card/card.js';
import { planMeters, meterState, meterFile } from '../card/install.js';
import { readRelease, planCore } from '../card/core.js';
import { themesOn, themesIn, planThemes, MAX } from '../card/themes.js';
import { copies } from '../card/copies.js';
import { encode, decode, clean } from '../theme/theme.js';
import { files } from '../player/live.js';
import firmware from '../data/firmware.json' with { type: 'json' };
import slots from '../data/data-slots.json' with { type: 'json' };
import builtinMeters from '../data/builtin-meters.json' with { type: 'json' };

const NOW = firmware.release, ZIP = `./core/${NOW.file}`;
export const practice = new URLSearchParams(location.search).has('practice');
/* ?practice: a pretend card inside the browser's own storage, for trying the windows without a Pocket. empty: a card without TAU */
export async function practiceCard(empty = false) {
  const top = await navigator.storage.getDirectory(), root = await top.getDirectoryHandle(empty ? 'practice-card-empty' : `practice-card-${NOW.version}`, { create: true }), c = new Card(root), enc = t => new TextEncoder().encode(JSON.stringify(t));
  if (empty) { for (const d of ['Cores', 'Assets', 'Platforms']) await root.getDirectoryHandle(d, { create: true }); return Object.assign(await Card.open(root), { name: 'Empty practice card' }); }
  if (!await c.read('Cores/alfatreze.TAU/core.json').catch(() => null)) {
    await c.write('Cores/alfatreze.TAU/core.json', enc({ core: { metadata: { version: NOW.version, platform_ids: ['tau'], shortname: 'TAU', author: 'alfatreze' } } })); await c.write('Cores/alfatreze.TAU/data.json', enc(slots));
    await c.write('Assets/tau/alfatreze.TAU/tau-packs.bin', (await files()).packs);
  }
  if (!await c.read(USER).catch(() => null)) await c.write(USER, new Uint8Array(131072));
  return Object.assign(await Card.open(root), { name: 'Practice card', copies: await top.getDirectoryHandle('practice-library', { create: true }) });
}
const button = (text, onclick, cls = 'button button-primary') => h('button', { type: 'button', class: cls, onclick }, text), ALSO = 'button button-outline';
const note = (text, cls = '') => h('p', { class: `notice ${cls}`, role: cls === 'bad' ? 'alert' : null }, text);
let card = null;

/* title; look(w): reads w.card and shows it; byHand(): the way without direct access; core: this window installs TAU itself */
function cardWindow({ title, look, byHand = () => null, core = false, only }) {
  const body = h('div', { class: 'dialog-body' }), box = h('dialog', { class: 'install', 'aria-labelledby': 'install-title' }, h('header', {}, h('h2', { id: 'install-title' }, title), h('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: () => busy || box.close() }, '×')), body);
  let busy = false; box.addEventListener('cancel', e => { if (busy) e.preventDefault(); }); box.addEventListener('close', () => box.remove()); const leave = e => { if (busy) e.preventDefault(); }; addEventListener('beforeunload', leave); box.addEventListener('close', () => removeEventListener('beforeunload', leave));
  const w = {
    get card() { return card; }, close: () => box.close(), show: (...kids) => body.replaceChildren(...kids.flat().filter(Boolean)), title: t => { box.querySelector('h2').textContent = t; },
    fail(e) { const m = explain(e), help = e?.needs === 'tau' && !core; if (!help) card = null; w.start(m ? [note(m, 'bad'), help ? h('div', { class: 'row' }, button(`Install TAU ${NOW.version}`, () => { box.close(); installCore(); })) : null] : null); },
    async look() { try { await look(w); } catch (e) { w.fail(e); } },
    start(top) {
      const go = pick => async () => { try { w.show(h('p', { role: 'status' }, 'Reading the card…')); card = await pick(); if (!card) return w.start(); await look(w); } catch (e) { w.fail(e); } };
      if (practice) return w.show(top, note('Practice mode: this uses a pretend card in your browser. No real card is touched.'), h('div', { class: 'row' }, button('Open the practice card', go(() => practiceCard())), core ? button('Open an empty one', go(() => practiceCard(true)), ALSO) : null));
      if (!supported()) return w.show(top, h('p', {}, 'This browser cannot write to an SD card. Chrome, Edge and other Chromium browsers on a computer can.', only ? ` ${only}` : ''), byHand(true));
      w.show(top, h('ol', { class: 'steps' }, h('li', {}, 'Put your Pocket’s SD card in this computer.'), h('li', {}, 'Choose the card itself: the folder with ', h('code', {}, 'Cores'), ' and ', h('code', {}, 'Assets'), ' in it.'), h('li', {}, 'You see every change before anything is written.')),
        h('div', { class: 'row' }, button('Choose the SD card', go(choose)), button('Use the last card', go(() => reopen(true)), ALSO)), byHand(false));
    },
    other: () => button('Choose another card', () => { card = null; w.start(); }, ALSO),
    head: tau => h('p', { class: 'card-name' }, h('strong', {}, card.name), tau ? ` · TAU ${tau.version}` : ' · without TAU'),
    /* the plan, and the button that writes it. done: what to say afterwards; extra: goes above the plan */
    plan(plan, { extra, done, tau = plan.tau, more, back }) {
      const nothing = !plan.files.length, few = plan.files.filter(f => !/tau-presets/.test(f.path)), rest = plan.files.length - few.length;
      w.show(w.head(tau), plan.warnings.map(x => note(x)), extra, h('h3', {}, nothing ? 'Nothing to change' : 'What will change'), h('ul', { class: 'changes' }, plan.steps.map(s => h('li', {}, s))),
        nothing ? null : h('details', {}, h('summary', {}, 'Every file'), h('ul', { class: 'paths' }, few.map(f => h('li', {}, h('code', {}, f.path), f.after ? '' : ' (removed)', f.before && f.keep ? '; the current one is kept as .prev' : '')), rest ? h('li', {}, `${rest} preset files in `, h('code', {}, COMMON + 'tau-presets')) : null)),
        h('div', { class: 'row' }, nothing ? button('Close', w.close) : button('Write to the card', () => write(plan, done)), back ? button('Back', back, ALSO) : w.other()), more);
    },
  };
  async function write(plan, done) {
    busy = true; const bar = h('progress', { max: plan.files.length, value: 0 }); w.show(h('p', { role: 'status' }, 'Writing. Leave the card in.'), bar);
    try { await apply(card, plan, n => { bar.value = n; }); w.show(h('p', { class: 'notice good', role: 'status' }, h('strong', {}, 'Done. '), 'Everything was written, read back and compared.'), h('ol', { class: 'steps' }, h('li', {}, 'Eject the card in your system before you take it out.'), done.map(x => h('li', {}, x))), h('div', { class: 'row' }, button('Close', w.close), button('Stay on this card', () => w.look(), ALSO))); }
    catch (e) { w.fail(e); } finally { busy = false; }
  }
  document.body.append(box); box.showModal(); if (card) w.look(); else w.start(); return w;
}

/* TAU itself, from the release zip kept with the site, or from one the visitor downloaded */
let fetched = null;
const latest = () => fetched ??= fetch(ZIP).then(async r => { if (!r.ok) throw 0; return new Uint8Array(await r.arrayBuffer()); }).catch(() => { throw new CardError('TAU could not be downloaded. Please try again.'); }).then(b => readRelease(b, NOW.sha256)).catch(e => { fetched = null; throw e; });
export function installCore() {
  let own = null;
  const pick = w => h('details', {}, h('summary', {}, 'Use a release zip you downloaded'), h('p', { class: 'small' }, 'For another version of TAU. This site checks that it is a whole release, but only knows the checksum of its own copy.'), h('label', { class: 'tool' }, 'Choose the zip', h('input', { type: 'file', class: 'sr', accept: '.zip', onchange: async e => { const f = e.target.files[0]; if (!f) return; try { own = await readRelease(new Uint8Array(await f.arrayBuffer())); } catch (x) { own = null; return w.show(w.head(), note(explain(x), 'bad'), h('div', { class: 'row' }, button('Back', () => w.look()))); } w.look(); } })));
  cardWindow({ title: 'Install or update TAU', core: true, only: 'Here you can download TAU and copy it yourself.',
    byHand: open => h('details', { open }, h('summary', {}, 'Do it by hand instead'), h('ol', {}, h('li', {}, h('a', { href: ZIP, download: NOW.file }, `Download TAU ${NOW.version}`), '.'), h('li', {}, 'Unzip it, and copy the folders Cores, Platforms and Assets onto the card. Merge them with what is there; do not replace whole folders.'), h('li', {}, 'Keep Saves, Settings and your music.'))),
    async look(w) {
      w.show(w.head(), h('p', { role: 'status' }, own ? 'Comparing with the card…' : `Fetching TAU ${NOW.version} and comparing it with the card…`)); const rel = own ?? await latest(), plan = await planCore(w.card, rel, own ? [] : NOW.gone), fresh = !plan.had;
      w.plan(plan, { tau: plan.had, more: pick(w), done: [fresh ? 'On the Pocket, open TAU from the Media group.' : 'Start TAU on the Pocket.', fresh ? h('span', {}, 'Then add your music with the ', h('a', { href: './library.html' }, 'library page'), '.') : h('span', {}, 'Coming from an older version? Open the ', h('a', { href: './library.html' }, 'library page'), ' once and check the library.')] });
    } });
}

/* what: { packages } */
export function install(what) {
  const items = what.packages.map(p => p.entry.name), drop = new Set();
  cardWindow({ title: items.length ? `Add ${items.length > 2 ? items.length + ' meters' : items.join(' and ')} to your Pocket` : 'Meters on your card', only: items.length ? 'Here you can download the file and copy it yourself.' : '',
    byHand: open => !items.length ? null : h('details', { open }, h('summary', {}, 'Do it by hand instead'), h('ol', {}, h('li', {}, 'Download the file: ', button('Download tau-meters.bin', async () => { try { save('tau-meters.bin', meterFile((await files()).packs, what.packages)); } catch (e) { alert(e.message); } }, 'text-link')),
      h('li', {}, 'Put it on the SD card in the folder ', h('code', {}, COMMON.slice(0, -1)), '.'), h('li', {}, 'Eject the card, then start TAU.')), h('p', { class: 'small' }, 'This file is for TAU 0.9. It holds the eight built-in meters and the ones you chose. If your card already has a tau-meters.bin, it replaces that list, so use the button above to keep what is there. Presets are not included.')),
    async look(w) {
      const st = await meterState(w.card), own = st.list.filter(e => !builtinMeters.includes(e.id) && !what.packages.some(p => p.entry.id === e.id));
      const extra = own.length ? h('fieldset', {}, h('legend', {}, 'Other meters you added'), own.map(e => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !drop.has(e.id), onchange: ev => { ev.target.checked ? drop.delete(e.id) : drop.add(e.id); w.look(); } }), `${e.name} ${e.version.join('.')}`))) : null;
      w.plan(await planMeters(w.card, what.packages, [...drop]), { extra, done: ['Start TAU on the Pocket.', 'Press Start, open METERS and pick one with A.'] });
    } });
}

const dots = t => h('span', { class: 'dots', 'aria-hidden': 'true' }, [t.dark.bg, t.dark.text, ...t.dark.accents.slice(0, 5)].map(c => h('i', { class: 'dot', style: `background:${c}` })));
const WHERE = ['Start TAU on the Pocket.', 'Press Start, open APPEARANCE, then THEME. Yours come after the built-in ones. MY THEMES edits them.'];
/* Put one theme on the card: as a new one, or in the place of one that is there (the one with its name, to begin with). */
export function installTheme(theme) {
  const rec = encode(clean(theme)); let at;
  cardWindow({ title: `Put ${theme.name} on your Pocket`, only: 'You can also set the same colours on the Pocket itself, under My Themes.', async look(w) {
    const st = await themesOn(w.card), full = st.list.length >= MAX; if (at === undefined || at >= st.list.length) { at = st.names.indexOf(theme.name); if (at < 0 && full) at = 0; }
    const want = st.list.slice(); if (at < 0) want.push(rec); else want[at] = rec;
    const extra = st.list.length ? h('label', { class: 'inline' }, 'Where', h('select', { onchange: e => { at = +e.target.value; w.look(); } }, h('option', { value: '-1', disabled: full, selected: at < 0 }, full ? 'As a new theme (all 8 places are taken)' : 'As a new theme'), st.names.map((n, i) => h('option', { value: String(i), selected: at === i }, `In the place of ${n} (${i + 1})`)))) : null;
    w.plan(planThemes(st, want, [at < 0 ? `Add ${theme.name} to your own themes (${want.length} of ${MAX})` : st.names[at] === theme.name ? `Change ${theme.name}` : `Put ${theme.name} in the place of ${st.names[at]}`]), { extra, done: WHERE });
  } });
}
/* The listener's own themes on the card. edit(theme): opens one in the editor */
export function manageThemes(edit) {
  let want = null, names, st, old = [];
  const when = d => d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }), named = list => list.map(r => decode(r).name).join(', ');
  const earlier = w => old.length ? h('details', {}, h('summary', {}, `Earlier copies in this browser (${old.length})`), h('p', { class: 'small' }, 'Made before each change. Putting themes back leaves your favorites, playlists and play counts as they are now.'), h('ul', { class: 'mine' }, old.map(c => { const list = themesIn(c.data); return h('li', {}, h('strong', {}, when(c.time)), h('span', { class: 'small' }, list.length ? named(list) : 'No themes'), h('span', { class: 'row' }, list.length ? button('Put themes back', () => { const p = planThemes(st, list, [`Put back the themes of ${when(c.time)}: ${named(list)}`]); if (p.files.length) p.warnings.push('Choose your theme again on the Pocket: TAU remembers the place in the list.'); w.plan(p, { done: WHERE, back: () => draw(w) }); }, 'tool') : null, button('Save file', () => save('tau-user.bin', c.data), 'tool'))); }))) : null;
  const draw = w => {
    const off = st.list.filter(r => !want.includes(r)), same = want.length === st.list.length && want.every((r, i) => r === st.list[i]);
    const rows = st.list.map(r => { const t = decode(r), out = !want.includes(r); return h('li', { class: out ? 'is-off' : '' }, dots(t), h('strong', {}, t.name), h('span', { class: 'row' }, out ? null : button('Edit', () => { w.close(); edit(t); }, 'tool'), button(out ? 'Put back' : 'Take off', () => { want = st.list.filter(x => x === r ? out : want.includes(x)); draw(w); }, 'tool'))); });
    const copy = h('p', { class: 'small' }, 'The same file holds your favorites, playlists and play counts, so this browser keeps a copy before every change. ', button('Save a copy of it', () => save('tau-user.bin', st.file), 'text-link'));
    if (same) return w.show(w.head(st.tau), rows.length ? [h('p', {}, `${rows.length} of ${MAX}. The Pocket shows the same ones under My Themes.`), h('ul', { class: 'mine' }, rows)] : h('p', {}, 'No themes of your own on this card yet. Make one in the editor, or pick one from the gallery.'), h('div', { class: 'row' }, button('Close', w.close), w.other()), copy, earlier(w));
    const plan = planThemes(st, want, off.map(r => `Take off ${names[st.list.indexOf(r)]}`)); if (want.some(r => st.list.indexOf(r) > st.list.indexOf(off[0]))) plan.warnings.push(`TAU remembers the place of your theme in the list. If you use one below ${names[st.list.indexOf(off[0])]}, choose it again on the Pocket.`);
    w.plan(plan, { extra: h('ul', { class: 'mine' }, rows), done: ['Start TAU on the Pocket.'], more: copy });
  };
  cardWindow({ title: 'Your themes on the card', async look(w) { st = await themesOn(w.card); want = st.list.slice(); names = st.names; old = await copies(card.copies).catch(() => []); draw(w); } });
}
