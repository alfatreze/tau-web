// The install window, for meters: choose the card, see what would change, write, done.
import { h, save } from './dom.js';
import { supported, choose, reopen, apply, explain, Card, COMMON } from '../card/card.js';
import { planMeters, meterState, meterFile } from '../card/install.js';
import { files } from '../player/live.js';
import firmware from '../data/firmware.json' with { type: 'json' };
import slots from '../data/data-slots.json' with { type: 'json' };
import builtinMeters from '../data/builtin-meters.json' with { type: 'json' };

export const practice = new URLSearchParams(location.search).has('practice');
/* ?practice: a pretend card inside the browser's own storage, a fresh card with the newest TAU, for trying the window without a Pocket */
export async function practiceCard() {
  const top = await navigator.storage.getDirectory(), root = await top.getDirectoryHandle(`practice-card-${firmware.release.version}`, { create: true }), c = new Card(root), enc = t => new TextEncoder().encode(JSON.stringify(t));
  if (!await c.read('Cores/alfatreze.TAU/core.json').catch(() => null)) {
    await c.write('Cores/alfatreze.TAU/core.json', enc({ core: { metadata: { version: firmware.release.version, platform_ids: ['tau'], shortname: 'TAU', author: 'alfatreze' } } })); await c.write('Cores/alfatreze.TAU/data.json', enc(slots));
    await c.write('Assets/tau/alfatreze.TAU/tau-packs.bin', (await files()).packs);
  }
  return Object.assign(await Card.open(root), { name: 'Practice card' });
}
let card = null;
/* what: { packages } */
export function install(what) {
  const items = what.packages.map(p => p.entry.name), body = h('div', { class: 'dialog-body' }), box = h('dialog', { class: 'install', 'aria-labelledby': 'install-title' },
    h('header', {}, h('h2', { id: 'install-title' }, items.length ? `Add ${items.length > 2 ? items.length + ' meters' : items.join(' and ')} to your Pocket` : 'Meters on your card'), h('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: () => box.close() }, '×')), body);
  let busy = false; box.addEventListener('cancel', e => { if (busy) e.preventDefault(); }); box.addEventListener('close', () => box.remove());
  const show = (...kids) => { body.replaceChildren(...kids.flat().filter(Boolean)); }, button = (text, onclick, cls = 'button button-primary') => h('button', { type: 'button', class: cls, onclick }, text), fail = e => { const m = explain(e); start(m ? h('p', { class: 'notice bad', role: 'alert' }, m) : null); };
  const byHand = () => h('details', { open: !supported() && !practice }, h('summary', {}, 'Do it by hand instead'), h('ol', {}, h('li', {}, 'Download the file: ', button('Download tau-meters.bin', async () => { try { save('tau-meters.bin', meterFile((await files()).packs, what.packages)); } catch (e) { show(h('p', { class: 'notice bad' }, e.message)); } }, 'text-link')),
    h('li', {}, 'Put it on the SD card in the folder ', h('code', {}, COMMON.slice(0, -1)), '.'), h('li', {}, 'Eject the card, then start TAU.')), h('p', { class: 'small' }, 'This file is for TAU 0.9. It holds the eight built-in meters and the ones you chose. If your card already has a tau-meters.bin, it replaces that list, so use the button above to keep what is there. Presets are not included.'));
  function start(note) {
    const go = pick => async () => { try { show(h('p', { role: 'status' }, 'Reading the card…')); card = await pick(); if (!card) return start(); await look(); } catch (e) { card = null; fail(e); } };
    if (practice) return show(note, h('p', { class: 'notice' }, 'Practice mode: this uses a pretend card in your browser. No real card is touched.'), button('Open the practice card', go(practiceCard)));
    if (!supported()) return show(note, h('p', {}, 'This browser cannot write to an SD card. Chrome, Edge and other Chromium browsers on a computer can. Here you can download the file and copy it yourself.'), items.length ? byHand() : null);
    show(note, h('ol', { class: 'steps' }, h('li', {}, 'Put your Pocket’s SD card in this computer.'), h('li', {}, 'Choose the card itself: the folder with ', h('code', {}, 'Cores'), ' and ', h('code', {}, 'Assets'), ' in it.'), h('li', {}, 'You see every change before anything is written.')),
      h('div', { class: 'row' }, button('Choose the SD card', go(choose)), button('Use the last card', go(() => reopen(true)), 'button button-outline')), items.length ? byHand() : null);
  }
  const drop = new Set();
  async function look() {
    let choices = null;
    const st = await meterState(card), own = st.list.filter(e => !builtinMeters.includes(e.id) && !what.packages.some(p => p.entry.id === e.id));
    if (own.length) choices = h('fieldset', {}, h('legend', {}, 'Other meters you added'), own.map(e => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !drop.has(e.id), onchange: ev => { ev.target.checked ? drop.delete(e.id) : drop.add(e.id); look().catch(fail); } }), `${e.name} ${e.version.join('.')}`)));
    const plan = await planMeters(card, what.packages, [...drop]);
    const nothing = !plan.files.length, more = plan.files.filter(f => /tau-presets/.test(f.path)).length;
    show(h('p', { class: 'card-name' }, h('strong', {}, card.name), ` · TAU ${plan.tau.version}`), plan.warnings.map(w => h('p', { class: 'notice' }, w)), choices, h('h3', {}, nothing ? 'Nothing to change' : 'What will change'), h('ul', { class: 'changes' }, plan.steps.map(s => h('li', {}, s))),
      nothing ? null : h('details', {}, h('summary', {}, 'Files that will be written'), h('ul', { class: 'paths' }, plan.files.filter(f => f.keep).map(f => h('li', {}, h('code', {}, f.path), f.after ? '' : ' (deleted)', f.before ? '; the current one is kept as .prev' : '')), more ? h('li', {}, `${more} preset files in `, h('code', {}, COMMON + 'tau-presets')) : null)),
      h('div', { class: 'row' }, nothing ? button('Close', () => box.close()) : button('Write to the card', () => write(plan)), button('Choose another card', () => { card = null; drop.clear(); start(); }, 'button button-outline')));
  }
  async function write(plan) {
    busy = true; const bar = h('progress', { max: plan.files.length, value: 0 }); show(h('p', { role: 'status' }, 'Writing. Leave the card in.'), bar);
    try { await apply(card, plan, n => { bar.value = n; }); show(h('p', { class: 'notice good', role: 'status' }, h('strong', {}, 'Done. '), 'Everything was written, read back and compared.'), h('ol', { class: 'steps' }, h('li', {}, 'Eject the card in your system before you take it out.'), h('li', {}, 'Start TAU on the Pocket.'), h('li', {}, 'Press Start, open METERS and pick one with A.')), button('Close', () => box.close())); }
    catch (e) { card = null; fail(e); } finally { busy = false; }
  }
  document.body.append(box); box.showModal(); if (card) look().catch(e => { card = null; fail(e); }); else start();
}
