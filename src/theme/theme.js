// A theme of TAU 0.9: four colours, three meter colours and one to eleven accents, for dark and for light. The player works out every other colour itself.
// encode() makes the player's own record (tg_theme_t, 90 bytes); test/theme.test.mjs compares it with the records inside the player.
import data from '../data/themes.json' with { type: 'json' };

export const POLS = ['dark', 'light'], NAME_MAX = 11, ACC_MAX = 11, RECORD = 90, FORMAT = 'tau-theme', SINCE = data.version;
export const FLAGS = { mono: 1, foot_text: 2, art: 8, art4: 16 }, EXACT = 4;      // EXACT: a listener's theme is drawn as picked
export const PLAIN = [['bg', 'background'], ['text', 'text'], ['chrome', 'footer'], ['onchrome', 'footer text']], ZONES = ['meter low', 'meter middle', 'meter high'];
const HEX = /^#[0-9a-f]{6}$/i, FLOORS = { acc: 45, dim: 45, zone: 30 };

export const snap = v => { const n = [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16)), f = (x, m) => Math.floor((x * m + 127) / 255); return f(n[0], 31) << 11 | f(n[1], 63) << 5 | f(n[2], 31); };
/* the colour the Pocket's screen gets, as #RRGGBB; snapping it again gives the same 16-bit colour */
export const toHex = c => { const r = c >> 11, g = c >> 5 & 63, b = c & 31; return '#' + [r << 3 | r >> 2, g << 2 | g >> 4, b << 3 | b >> 2].map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase(); };
const lin = x => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }, lum = h => [1, 3, 5].reduce((s, at, i) => s + [0.2126, 0.7152, 0.0722][i] * lin(parseInt(h.slice(at, at + 2), 16)), 0);
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

const side = d => ({ bg: d.bg, text: d.text, chrome: d.chrome, onchrome: d.onchrome, zones: d.zones.slice(), accents: d.accents.map(a => typeof a === 'string' ? a : a[1]) });
export const BUILTIN = data.themes.map(t => ({ name: t.name, about: t.editions, names: t.dark.accents.map(a => a[0]), flags: t.flags, floors: t.floors, dark: side(t.dark), light: side(t.light) }));
/* Keep only what a theme holds, colours as the Pocket shows them. */
export const clean = t => ({ format: FORMAT, version: 1, name: t.name, flags: Object.keys(FLAGS).filter(f => t.flags?.includes(f)), floors: { ...FLOORS, ...Object.fromEntries(Object.keys(FLOORS).filter(k => t.floors?.[k] != null).map(k => [k, t.floors[k]])) },
  ...Object.fromEntries(POLS.map(p => { const f = c => toHex(snap(c)), d = side(t[p]); return [p, { ...Object.fromEntries(PLAIN.map(([k]) => [k, f(d[k])])), zones: d.zones.map(f), accents: d.accents.map(f) }]; })) });
export const nameOf = v => v.toUpperCase().replace(/[^A-Z0-9 _-]/g, '').trim().slice(0, NAME_MAX).trim();

/* Reasons a file is not a theme the player could hold, in plain words; [] = fine. */
export function problems(t) {
  if (!t || typeof t !== 'object' || Array.isArray(t)) return ['This is not a theme'];
  if (t.dark?.text_primary || t.light?.text_primary) return ['This file was made for TAU 0.8. Themes work differently from TAU 0.9 on, so it has to be made again in the theme editor'];
  if (t.format !== FORMAT) return ['This is not a Tau theme file']; if (t.version !== 1) return ['This theme file is from a newer version of the site'];
  const why = [];
  if (typeof t.name !== 'string' || !t.name || nameOf(t.name) !== t.name) why.push(`The name must be 1 to ${NAME_MAX} characters: capital letters, digits, space, _ or -`);
  else if (BUILTIN.some(b => b.name === t.name)) why.push(`${t.name} is the name of a built-in theme`);
  if (!Array.isArray(t.flags) || t.flags.some(f => typeof f !== 'string' || !Object.hasOwn(FLAGS, f))) why.push('The list of options holds something unknown');
  if (!t.floors || Object.keys(FLOORS).some(k => !Number.isInteger(t.floors[k]) || t.floors[k] < 10 || t.floors[k] > 70)) why.push('The contrast limits must be whole numbers from 10 to 70');
  for (const p of POLS) {
    const d = t[p]; if (!d || typeof d !== 'object') { why.push(`The ${p} colours are missing`); continue; }
    const ok = c => typeof c === 'string' && HEX.test(c);
    for (const [k, label] of PLAIN) if (!ok(d[k])) why.push(`${p}: the ${label} is not a colour`);
    if (!Array.isArray(d.zones) || d.zones.length !== 3 || !d.zones.every(ok)) why.push(`${p}: there must be three meter colours`);
    if (!Array.isArray(d.accents) || !d.accents.length || d.accents.length > ACC_MAX || !d.accents.every(ok)) why.push(`${p}: there must be 1 to ${ACC_MAX} accents`);
  }
  if (!why.length && t.dark.accents.length !== t.light.accents.length) why.push('Dark and light must have the same number of accents');
  return why;
}
/* What the gallery asks on top: words that can be read. The player itself only advises. */
export const unreadable = t => POLS.flatMap(p => [['text', 'bg', 'text', 'background'], ['onchrome', 'chrome', 'footer text', 'footer']].filter(([a, b]) => contrast(toHex(snap(t[p][a])), toHex(snap(t[p][b]))) < 4.4).map(([, , a, b]) => `${p}: the ${a} is hard to read on the ${b}`));

/* exact: how a listener's theme is stored; the built-in ones are not */
export function encode(t, exact = true) {
  const out = new Uint8Array(RECORD), d = new DataView(out.buffer); for (let i = 0; i < Math.min(NAME_MAX, t.name.length); i++) out[i] = t.name.charCodeAt(i);
  out[12] = t.flags.reduce((n, f) => n | FLAGS[f], exact ? EXACT : 0); out[13] = t.dark.accents.length; out[14] = t.floors.acc; out[15] = t.floors.dim; out[16] = t.floors.zone;
  POLS.forEach((p, m) => { const c = t[p]; [c.bg, c.text, c.chrome, c.onchrome, ...c.zones, ...c.accents].forEach((h, i) => d.setUint16(18 + 36 * m + 2 * i, snap(h), true)); }); return out;
}
export function decode(b) {
  if (b.length !== RECORD || b[13] < 1 || b[13] > ACC_MAX) throw new Error('This is not a whole theme');
  const d = new DataView(b.buffer, b.byteOffset, RECORD), end = b.indexOf(0), side = m => { const c = i => toHex(d.getUint16(18 + 36 * m + 2 * i, true)); return { bg: c(0), text: c(1), chrome: c(2), onchrome: c(3), zones: [4, 5, 6].map(c), accents: Array.from({ length: b[13] }, (_, i) => c(7 + i)) }; };
  return { format: FORMAT, version: 1, name: String.fromCharCode(...b.subarray(0, Math.min(NAME_MAX, end < 0 ? NAME_MAX : end))), flags: Object.keys(FLAGS).filter(f => b[12] & FLAGS[f]), floors: { acc: b[14], dim: b[15], zone: b[16] }, dark: side(0), light: side(1) };
}
/* The player's list of a listener's own themes (tm_set_t). */
export function pack(list) { const out = new Uint8Array(4 + RECORD * list.length); out[0] = 1; out[1] = list.length; list.forEach((t, i) => out.set(encode(t), 4 + RECORD * i)); return out; }
/* A theme in an address. */
export const toCode = t => btoa(String.fromCharCode(...encode(t))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export function fromCode(s) { const t = decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))); if (problems({ ...t, name: 'X' }).length) throw new Error('This link is damaged'); return t; }
export const text = t => JSON.stringify(clean(t), null, 1) + '\n', fileName = t => `${t.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
