// What an install would change on a card, worked out before anything is written.
import { same } from './bytes.js';
import { compose, entriesOf, needs, FLAG, MAX_METERS } from './meter-bin.js';
import { WINAMP_BARS } from './tmeter.js';
import { withThemes, parseAssets, packThemes, packContainer, MAX_THEMES, BUILTIN } from './themes.js';
import { CardError, BIN, ASSETS, PACKS, PRESETS } from './card.js';

const ver = v => v.join('.');
async function tauOn(card, slot, what) {
  const t = await card.tau();
  if (!t) throw new CardError('TAU is not installed on this card. Install it first (with Tau Omega or the release zip), then come back.');
  if (!t.slots.has(slot)) throw new CardError(`TAU ${t.version} on this card cannot load ${what}. Update TAU to 0.8.0 or newer first.`);
  return t;
}
export async function meterState(card) {
  const tau = await tauOn(card, 'tau-meters.bin', 'extra meters'), own = await card.read(BIN), builtin = await card.read(PACKS); let list, source = 'user', note = '';
  try { list = own && entriesOf(own); if (list && !list.some(e => e.flags & FLAG.fallback)) throw new Error('no fallback'); } catch { list = null; note = 'The meter file on the card is damaged, so the player is using its built-in meters. It will be replaced; a copy is kept.'; }
  if (!list) { source = 'built-in'; if (!builtin) throw new CardError('The built-in meters of TAU are missing on this card. Install TAU again first.'); try { list = entriesOf(builtin); } catch { throw new CardError('The built-in meters of TAU on this card are damaged. Install TAU again first.'); } }
  return { tau, own, builtin, list, source, note };
}
/* add: results of readPackage (all ok); remove: ids */
export async function planMeters(card, add, remove = []) {
  const st = await meterState(card), list = st.list.slice(), steps = [], files = [], warnings = st.note ? [st.note] : [];
  for (const id of remove) {
    const i = list.findIndex(e => e.id === id); if (i < 0) continue;
    if (id === WINAMP_BARS || list[i].flags & FLAG.fallback) throw new CardError('Winamp Bars cannot be removed: the player falls back to it when another meter fails.');
    steps.push(`Remove ${list[i].name} from the meter list`); list.splice(i, 1);
  }
  for (const p of add) {
    const e = p.entry, no = needs(p.abi, e.tauMin, st.tau.tau); if (no) throw new CardError(`${e.name} ${no}. This card has TAU ${st.tau.version}.`);
    const i = list.findIndex(x => x.id === e.id), clash = list.find(x => x.id !== e.id && x.id.slice(0, 8) === e.id.slice(0, 8));
    if (clash) throw new CardError(`${e.name} and ${clash.name} have ids that the player cannot tell apart, so ${e.name} cannot be installed next to it.`);
    if (i >= 0) {
      const old = list[i]; if (same(old.pack, e.pack) && ver(old.version) === ver(e.version) && old.name === e.name) { steps.push(`${e.name} ${ver(e.version)} is already on the card`); }
      else { steps.push(`Replace ${old.name} ${ver(old.version)} with ${e.name} ${ver(e.version)}`); list[i] = { ...e, flags: e.flags | old.flags & FLAG.fallback }; }
    } else { list.push(e); steps.push(`Add ${e.name} ${ver(e.version)} at the end of the meter list`); }
    const dir = PRESETS + e.id.slice(0, 8) + '/', pre = [...p.files].filter(([n]) => n.startsWith('presets/'));
    if (pre.length) { if (await card.read(dir + 'index.tpi')) steps.push(`Keep the presets of ${e.name} that are already on the card`); else { for (const [n, b] of pre) { const path = dir + n.slice(8), before = await card.read(path); if (!before || !same(before, b)) files.push({ path, before, after: b }); } steps.push(`Add ${pre.filter(([n]) => n.endsWith('.tpr')).length} presets for ${e.name}`); } }
    if (list.some(x => x.id !== e.id && x.id.slice(4, 8) === e.id.slice(4, 8))) warnings.push(`${e.name} runs, but the player cannot save its settings next to another meter with a similar id.`);
  }
  if (list.length > MAX_METERS) throw new CardError(`The player holds at most ${MAX_METERS} meters. Remove one first.`);
  if (list.length !== st.list.length || list.some((e, i) => e !== st.list[i])) files.push({ path: BIN, before: st.own, after: compose(list), keep: true });
  if (files.some(f => f.path === BIN)) steps.push(`Keep the other ${list.length - add.length} meters, in their order`);
  return { steps, warnings, files, list, tau: st.tau };
}
export async function themeState(card) {
  const tau = await tauOn(card, 'tau-assets.bin', 'themes'), own = await card.read(ASSETS); let themes = [], note = '', usable = true;
  if (own) try { themes = parseAssets(own).themes; } catch (e) { usable = false; note = `The theme file on the card is damaged (${e.message}), so the player ignores it. It will be replaced; a copy is kept.`; }
  return { tau, own, themes, note, usable };
}
/* list: the themes that shall be on the card afterwards, in order */
export async function planThemes(card, list) {
  const st = await themeState(card), before = new Map(st.themes.map(t => [t.name, JSON.stringify(t)])), steps = [], after = withThemes(st.usable ? st.own : null, list);
  for (const t of list) { const b = before.get(t.name); steps.push(b === undefined ? `Add ${t.name}` : b === JSON.stringify(t) ? `Keep ${t.name}` : `Replace ${t.name} with the new version`); before.delete(t.name); }
  for (const n of before.keys()) steps.push(`Remove ${n}`);
  if (list.length) steps.push(`They appear in Settings, Appearance, Theme, after ${BUILTIN.map(b => b.name).join(' and ')}`);
  const files = (st.own && after ? same(st.own, after) : !st.own && !after) ? [] : [{ path: ASSETS, before: st.own, after, keep: true }];
  return { steps, warnings: st.note ? [st.note] : [], files, tau: st.tau };
}
export const meterFile = (base, add) => { const list = entriesOf(base); for (const { entry: e } of add) { const i = list.findIndex(x => x.id === e.id); if (i < 0) list.push(e); else list[i] = { ...e, flags: e.flags | list[i].flags & FLAG.fallback }; } return compose(list); };
export const themeFile = list => packContainer([{ tag: 'THEM', data: packThemes(list) }]);
export { MAX_THEMES };
