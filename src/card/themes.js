// The themes a listener made (My Themes), on a card: the same ones the Pocket's own editor changes.
import { same, latin1 } from './bytes.js';
import { CardError, USER } from './card.js';
import { read, commit, section, THEMES } from './user-file.js';
import { decode, RECORD, NAME_MAX, ACC_MAX } from '../theme/theme.js';

export const MAX = 8;
/* the records in a themes section, with the player's own test: one bad record and the player shows none */
function records(b) {
  if (!b?.length) return []; const n = b[1]; if (b[0] !== 1 || n > MAX || b.length < 4 + n * RECORD) return null;
  const list = Array.from({ length: n }, (_, i) => b.slice(4 + i * RECORD, 4 + (i + 1) * RECORD)); return list.every(r => r[0] && !r[NAME_MAX] && r[13] >= 1 && r[13] <= ACC_MAX && r[14] <= 70 && r[15] <= 70 && r[16] <= 70) ? list : null;
}
export const themesIn = file => { const f = read(file); return f.state === 'ok' ? records(section(f, THEMES)) ?? [] : []; };
export async function themesOn(card) {
  const tau = await card.tau(); if (!tau) throw new CardError('TAU is not on this card yet.', 'tau'); if (!tau.slots.has('tau-user.bin')) throw new CardError(`TAU ${tau.version} on this card has no themes of your own. That came with TAU 0.9.`, 'tau');
  const file = await card.read(USER); if (!file) throw new CardError('TAU has not saved anything on this card yet. Start TAU on the Pocket once, quit it, and come back: your themes go into the file it makes.');
  const f = read(file), stop = { size: 'has the wrong size', damaged: 'is damaged' }[f.state];
  if (stop) throw new CardError(`The file with your favorites, playlists and themes ${stop}, so nothing was changed. Tau Omega can put back a copy if it has one. The file is ${USER}.`);
  if (f.state === 'newer') throw new CardError('The saved data on this card is from a newer TAU than this site knows, so nothing was changed.');
  const list = records(section(f, THEMES)); if (!list) throw new CardError('The themes saved on this card are damaged, so nothing was changed.');
  return { tau, file, list, names: list.map(r => decode(r).name) };
}
/* want: the records that should be there, in order; steps: what to tell the listener */
export function planThemes(st, want, steps) {
  if (want.length > MAX) throw new CardError(`TAU keeps at most ${MAX} themes of your own. Take one off first, or put this one in the place of another.`);
  if (want.length === st.list.length && want.every((r, i) => same(r, st.list[i]))) return { steps: ['This is already on the card'], warnings: [], files: [], tau: st.tau };
  const b = new Uint8Array(4 + want.length * RECORD); b[0] = 1; b[1] = want.length; want.forEach((r, i) => b.set(r, 4 + i * RECORD));
  const after = commit(st.file, THEMES, b); if (!after) throw new CardError('Your playlists take up the room themes need. Remove a playlist first.');
  const was = read(st.file), now = read(after); if (now.state !== 'ok' || !same(section(now, THEMES), b) || was.sections.some(s => s.id !== THEMES && !same(section(now, s.id), s.data))) throw new Error('The new file did not pass its own check. Nothing was written.');
  return { steps: [...steps, 'Keep your favorites, playlists and play counts'], warnings: [], files: [{ path: USER, before: st.file, after }], tau: st.tau };
}
