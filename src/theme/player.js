// The coming player's own theme code, reached through its screens module.
import { BUILTIN, decode, pack, RECORD } from './theme.js';
const WHICH = { bg: 0, text: 1, chrome: 2, onchrome: 3, accents: 4, zones: 5 };      // the player's order of the colours one can edit
/* Give the player these themes as the listener's own; they come after the built-in ones. */
export function own(s, list) { const b = pack(list); s.mem.set(b, s.x.scr_assets()); if (s.x.scr_user(b.length) !== list.length) throw new Error('The player refused this theme'); }
export const wear = (s, mode, accent, slot = 0) => { s.theme(BUILTIN.length + slot, mode, accent); s.step(0); s.step(0); };
/* What MY THEMES > NEW makes of a built-in theme: a copy that looks the same, with every colour free to change. */
export function copyOf(s, i) { const at = s.x.scr_copy(i); return decode(s.mem.slice(at, at + RECORD)); }
export const seed = (s, i) => { const at = s.x.scr_seed(i); return s.mem.slice(at, at + RECORD); };
/* The readable colour the player's own editor would suggest for a pick of theme 0 (the pick itself when it is fine), as 16 bits. key: 'text', 'accents', ... ; n: which accent or meter colour */
export const suggest = (s, mode, key, n = 0) => s.x.scr_suggest(0, mode, WHICH[key] + (key === 'zones' ? n : 0), key === 'accents' ? n : 0);
