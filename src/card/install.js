// What an install would change on a card, worked out before anything is written.
import { same } from './bytes.js';
import { compose, entriesOf, needs, abiOf, FLAG, MAX_METERS } from './meter-bin.js';
import { WINAMP_BARS } from './tmeter.js';
import { CardError, BIN, PACKS, PRESETS } from './card.js';

const ver = v => v.join('.');
async function tauOn(card, slot, what) {
  const t = await card.tau();
  if (!t) throw new CardError('TAU is not on this card yet.', 'tau');
  if (!t.slots.has(slot)) throw new CardError(`TAU ${t.version} on this card cannot load ${what}. Update TAU first.`, 'tau');
  return t;
}
export async function meterState(card) {
  const tau = await tauOn(card, 'tau-meters.bin', 'extra meters'), own = await card.read(BIN), builtin = await card.read(PACKS); let list, source = 'user', note = '';
  try { list = own && entriesOf(own); if (list && !list.some(e => e.flags & FLAG.fallback)) throw new Error('no fallback'); } catch { list = null; note = 'The meter file on the card is damaged, so the player is using its built-in meters. It will be replaced; a copy is kept.'; }
  if (!list) { source = 'built-in'; if (!builtin) throw new CardError('The built-in meters of TAU are missing on this card. Install TAU again first.', 'tau'); try { list = entriesOf(builtin); } catch { throw new CardError('The built-in meters of TAU on this card are damaged. Install TAU again first.', 'tau'); } }
  return { tau, own, builtin, list, source, note };
}
/* add: results of readPackage (all ok); remove: ids */
export async function planMeters(card, add, remove = []) {
  const st = await meterState(card), list = st.list.slice(), steps = [], files = [], warnings = st.note ? [st.note] : [];
  // A list made for an older TAU hides what this one brought: its own meters come up to date, and one it added since then joins.
  if (st.source === 'user') {
    let built = []; try { built = entriesOf(st.builtin ?? new Uint8Array()); } catch { /* the card's own meters are damaged: leave the list as it is */ }
    const known = Math.max(...list.map(e => abiOf(e.pack))); let fresh = 0;
    for (const b of built) { const i = list.findIndex(e => e.id === b.id); if (i < 0) { if (abiOf(b.pack) > known) { list.push(b); steps.push(`Add ${b.name}, which came with TAU ${st.tau.version}`); } } else if (abiOf(b.pack) > abiOf(list[i].pack)) { list[i] = { ...b, flags: list[i].flags }; fresh++; } }
    if (fresh) steps.push(`Update ${fresh} built-in ${fresh === 1 ? 'meter' : 'meters'} to TAU ${st.tau.version}`);
  }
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
    const dir = PRESETS + e.id.slice(0, 8) + '/', pre = [...p.files].filter(([n]) => n.startsWith('presets/')).sort(([a], [b]) => a.endsWith('index.tpi') - b.endsWith('index.tpi'));       // the list last: a folder with a list counts as complete
   
    if (pre.length) { if (await card.read(dir + 'index.tpi')) steps.push(`Keep the presets of ${e.name} that are already on the card`); else { for (const [n, b] of pre) { const path = dir + n.slice(8), before = await card.read(path); if (!before || !same(before, b)) files.push({ path, before, after: b }); } steps.push(`Add ${pre.filter(([n]) => n.endsWith('.tpr')).length} presets for ${e.name}`); } }
    if (list.some(x => x.id !== e.id && x.id.slice(4, 8) === e.id.slice(4, 8))) warnings.push(`${e.name} runs, but the player cannot save its settings next to another meter with a similar id.`);
  }
  if (list.length > MAX_METERS) throw new CardError(`The player holds at most ${MAX_METERS} meters. Remove one first.`);
  if (list.length !== st.list.length || list.some((e, i) => e !== st.list[i])) files.push({ path: BIN, before: st.own, after: compose(list), keep: true });
  if (files.some(f => f.path === BIN)) steps.push(`Keep the other meters, in their order`);
  return { steps, warnings, files, list, tau: st.tau };
}
export const meterFile = (base, add) => { const list = entriesOf(base); for (const { entry: e } of add) { const i = list.findIndex(x => x.id === e.id); if (i < 0) list.push(e); else list[i] = { ...e, flags: e.flags | list[i].flags & FLAG.fallback }; } return compose(list); };
