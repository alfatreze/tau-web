// Theme data and the theme file (tau-assets.bin). Port of tau-alpha tools/gen_themes.py and tools/tau_assets.py; test/files.test.mjs compares the two.
import { crc32, view, latin1, ascii, concat } from './bytes.js';
import fw from '../data/firmware.json' with { type: 'json' };

export const ROLES = fw.roles, ROLE_COUNT = fw.roleCount, PALETTE = fw.palette, BUILTIN = fw.themes, POLS = ['dark', 'light'];
export const ROLE_KEYS = Object.keys(ROLES), MAX_THEMES = 4, MAX_BYTES = 0x10000;
const RULES = [['text_primary', ['surface', 'base', 'ramp'], 4.5], ['text_secondary', ['surface', 'base'], 3.0], ['text_secondary', ['ramp'], 2.6]];

const pack565 = (r, g, b) => Math.floor((r * 31 + 127) / 255) << 11 | Math.floor((g * 63 + 127) / 255) << 5 | Math.floor((b * 31 + 127) / 255);
export function snap(v) { if (/^0x/i.test(v)) return parseInt(v, 16); const s = v.replace(/^#+/, ''); return pack565(...[0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16))); }
export const rgb8 = c => [Math.floor((c >> 11) * 255 / 31), Math.floor((c >> 5 & 63) * 255 / 63), Math.floor((c & 31) * 255 / 31)];
/* the colour the Pocket's screen gets, as #RRGGBB; snapping it again gives the same 16-bit colour */
export const toHex = c => { const r = c >> 11, g = c >> 5 & 63, b = c & 31; return '#' + [r << 3 | r >> 2, g << 2 | g >> 4, b << 3 | b >> 2].map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase(); };
const lin = x => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
export const lum = c => { const [r, g, b] = rgb8(c); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const luma = ([r, g, b]) => Math.floor((2126 * r + 7152 * g + 722 * b) / 10000);
export function accentOf(a, pol) { if (pol !== 'light') return a; let c = rgb8(a); const l = luma(c); if (l > 110) c = c.map(x => Math.floor(x * 110 / l)); return pack565(...c); }
export function gradTop(accent, target) { let c = rgb8(accent); const l = luma(c) || 1; c = c.map(x => Math.floor((x * target + Math.floor(l / 2)) / l)).map(x => Math.min(255, Math.floor((x + target + 1) / 2))); return pack565(...c); }
export function mix565(a, b, n, d) { let out = 0; for (const [s, m] of [[11, 31], [5, 63], [0, 31]]) out |= Math.floor(((a >> s & m) * (d - n) + (b >> s & m) * n) / d) << s; return out; }

/* Every contrast rule with its worst case: [{ pol, fg, against, ratio, need, ok, accent? }] */
export function checks(t) {
  const out = [];
  for (const pol of POLS) {
    const d = t[pol], ramps = PALETTE.flatMap(p => { const top = gradTop(accentOf(p.color, pol), d.bg_luma); return [top, mix565(top, snap(d.bg_bottom), 20, 40)]; });
    for (const [fg, bgs, need] of RULES) {
      let ratio = 99, against = '';
      for (const k of bgs) for (const c of k === 'ramp' ? ramps : [snap(d[k])]) { const r = contrast(snap(d[fg]), c); if (r < ratio) { ratio = r; against = k; } }
      out.push({ pol, fg, against, ratio, need, ok: ratio >= need });
    }
    if (pol === 'light') { let ratio = 99, accent = ''; for (const p of PALETTE) { const r = contrast(accentOf(p.color, pol), snap(d.surface)); if (r < ratio) { ratio = r; accent = p.name; } } out.push({ pol, fg: 'accent', against: 'surface', ratio, need: 3, ok: ratio >= 3, accent }); }
  }
  return out;
}
/* Reasons a theme cannot be used, in plain words; [] = fine. `taken`: names already in use besides the built-in ones. */
export function problems(t, taken = []) {
  if (!t || typeof t !== 'object') return ['This is not a theme'];
  const why = [];
  if (typeof t.name !== 'string' || !/^[A-Z0-9 _-]{1,15}$/.test(t.name) || !t.name.trim()) why.push('The name must be 1 to 15 characters: capital letters, digits, space, _ or -');
  else if (BUILTIN.some(b => b.name === t.name)) why.push(`${t.name} is the name of a built-in theme`);
  else if (taken.includes(t.name)) why.push(`${t.name} is already used`);
  let whole = true;
  for (const pol of POLS) {
    const d = t[pol]; if (!d || typeof d !== 'object') { why.push(`The ${pol} colours are missing`); whole = false; continue; }
    for (const k of ROLE_KEYS) if (typeof d[k] !== 'string' || !/^(#[0-9a-f]{6}|0x[0-9a-f]{4})$/i.test(d[k])) { why.push(`${pol}: ${k} is not a colour`); whole = false; }
    if (!Number.isInteger(d.bg_luma) || d.bg_luma < 20 || d.bg_luma > 235) { why.push(`${pol}: bg_luma must be a whole number from 20 to 235`); whole = false; }
  }
  if (whole) for (const c of checks(t)) if (!c.ok) why.push(`${c.pol}: ${label(c.fg)} on ${label(c.against)} has a contrast of ${c.ratio.toFixed(2)}, and it needs ${c.need}`);
  return why;
}
export const label = k => ({ bg_bottom: 'screen background', surface: 'selected and panel surface', surface_track: 'bar track', text_primary: 'main text', text_secondary: 'secondary text', on_accent: 'text on the accent', ok: 'good', warn: 'warning', danger: 'danger', base: 'page background', chrome: 'footer bar', pill: 'format pill', error: 'error', faint: 'faint text', splash_bg: 'loading background', splash_bar: 'loading bar', fs_red: 'full-screen red', fs_track: 'full-screen track', ramp: 'the tinted background', accent: 'the accent' })[k] || k;

/* Keep only what a theme file holds, colours as the Pocket shows them. */
export const clean = t => ({ name: t.name, ...Object.fromEntries(POLS.map(p => [p, { bg_luma: t[p].bg_luma, ...Object.fromEntries(ROLE_KEYS.map(k => [k, toHex(snap(t[p][k]))])) }])) });

export function encodeTheme(t) {
  const e = new Uint8Array(20 + 4 * ROLE_COUNT), d = view(e); e.set(ascii(t.name)); e[16] = t.dark.bg_luma; e[17] = t.light.bg_luma;
  POLS.forEach((p, i) => { for (const k of ROLE_KEYS) d.setUint16(20 + 2 * (i * ROLE_COUNT + ROLES[k]), snap(t[p][k]), true); });
  return e;
}
export function packThemes(list) {
  if (list.length < 1 || list.length > MAX_THEMES) throw new Error(`A theme file holds 1 to ${MAX_THEMES} themes`);
  const names = []; for (const t of list) { const why = problems(t, names); if (why.length) throw new Error(`${t?.name || 'Theme'}: ${why.join('; ')}`); names.push(t.name); }
  const body = concat(list.map(encodeTheme)), head = new Uint8Array(12), d = view(head);
  head.set(ascii('TTHM')); d.setUint16(4, 1, true); head[6] = ROLE_COUNT; head[7] = list.length; d.setUint32(8, crc32(body), true);
  return concat([head, body]);
}
/* One theme as the player reads it, without the contrast rules: for the live preview while someone is still choosing colours. */
export function previewFile(t) { const body = encodeTheme(t), head = new Uint8Array(12), d = view(head); head.set(ascii('TTHM')); d.setUint16(4, 1, true); head[6] = ROLE_COUNT; head[7] = 1; d.setUint32(8, crc32(body), true); return packContainer([{ tag: 'THEM', data: concat([head, body]) }]); }
/* A theme in an address: the name and the colours, as short as they get. */
export const toCode = t => btoa(String.fromCharCode(...encodeTheme(t))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export function fromCode(s) { const b = Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)); if (b.length !== 20 + 4 * ROLE_COUNT) throw new Error('This link does not hold a whole theme'); const head = new Uint8Array(12), d = view(head); head.set(ascii('TTHM')); d.setUint16(4, 1, true); head[6] = ROLE_COUNT; head[7] = 1; d.setUint32(8, crc32(b), true); return parseThemes(concat([head, b]))[0]; }
/* The nearest colour that passes: the text (or, for the accent, the surface) is moved towards black or white in small steps. */
export function suggest(t, c) {
  const k = c.fg === 'accent' ? 'surface' : c.fg, now = rgb8(snap(t[c.pol][k]));
  for (let i = 1; i <= 64; i++) for (const to of c.pol === 'dark' ? [255, 0] : [0, 255]) {
    const v = toHex(pack565(...now.map(x => Math.round(x + (to - x) * i / 64)))), n = { ...t, [c.pol]: { ...t[c.pol], [k]: v } }, was = checks(t).filter(x => x.pol === c.pol), is = checks(n).filter(x => x.pol === c.pol);
    if (is.every((x, j) => x.ok || !was[j].ok && x.fg !== c.fg) ) return { role: k, value: v };
  }
  return null;
}
export function packContainer(sections) {
  const n = sections.length, table = new Uint8Array(16 * n), t = view(table), head = new Uint8Array(12), h = view(head); let off = 12 + 16 * n;
  sections.forEach(({ tag, data }, i) => { table.set(ascii(tag), 16 * i); t.setUint32(16 * i + 4, off, true); t.setUint32(16 * i + 8, data.length, true); t.setUint32(16 * i + 12, crc32(data), true); off += data.length; });
  head.set(ascii('TAUA')); h.setUint16(4, 1, true); h.setUint16(6, n, true); h.setUint32(8, crc32(table), true);
  const out = concat([head, table, ...sections.map(s => s.data)]);
  if (out.length > MAX_BYTES) throw new Error('The theme file would be over 64 KiB, which is all the player reads');
  return out;
}
/* -> { sections: [{ tag, data }], themes: [theme] }; throws when the player would refuse the file */
export function parseAssets(b) {
  if (b.length < 12 || latin1(b.subarray(0, 4)) !== 'TAUA') throw new Error('This is not a Tau assets file');
  const d = view(b), n = d.getUint16(6, true);
  if (d.getUint16(4, true) !== 1) throw new Error('The assets file has an unknown version');
  if (n > 8 || b.length < 12 + 16 * n) throw new Error('The assets file has a damaged table');
  if (crc32(b.subarray(12, 12 + 16 * n)) !== d.getUint32(8, true)) throw new Error('The table of the assets file does not match its checksum');
  const sections = [];
  for (let i = 0; i < n; i++) {
    const o = 12 + 16 * i, off = d.getUint32(o + 4, true), len = d.getUint32(o + 8, true), tag = latin1(b.subarray(o, o + 4));
    if (off + len > b.length) throw new Error(`Section ${tag} runs past the end`);
    const data = b.slice(off, off + len); if (crc32(data) !== d.getUint32(o + 12, true)) throw new Error(`Section ${tag} does not match its checksum`);
    sections.push({ tag, data });
  }
  const them = sections.find(s => s.tag === 'THEM');
  return { sections, themes: them ? parseThemes(them.data) : [] };
}
export function parseThemes(b) {
  const d = view(b);
  if (b.length < 12 || latin1(b.subarray(0, 4)) !== 'TTHM') throw new Error('The theme section is damaged');
  const rc = b[6], tc = b[7], per = 20 + 4 * rc;
  if (d.getUint16(4, true) !== 1 || tc < 1) throw new Error('The theme section has an unknown version');
  if (crc32(b.subarray(12)) !== d.getUint32(8, true)) throw new Error('The themes do not match their checksum');
  if (b.length !== 12 + per * tc) throw new Error('The theme section has the wrong size');
  return Array.from({ length: tc }, (_, i) => {
    const o = 12 + i * per, z = b.subarray(o, o + 16).indexOf(0), t = { name: latin1(b.subarray(o, o + (z < 0 ? 16 : z))) };
    POLS.forEach((p, k) => { t[p] = { bg_luma: Math.min(235, Math.max(20, b[o + 16 + k])) }; for (const r of ROLE_KEYS) t[p][r] = ROLES[r] < rc ? toHex(d.getUint16(o + 20 + 2 * (k * rc + ROLES[r]), true)) : BUILTIN[0][p][r]; });
    return t;
  });
}
/* The file for a card: these themes, and every other section that was already there, untouched and in place. */
export function withThemes(existing, list) {
  const old = existing ? parseAssets(existing).sections : [], rest = old.filter(s => s.tag !== 'THEM');
  if (!list.length) return rest.length ? packContainer(rest) : null;
  const them = { tag: 'THEM', data: packThemes(list) }, at = old.findIndex(s => s.tag === 'THEM');
  return packContainer(at < 0 ? [them, ...rest] : old.map(s => s.tag === 'THEM' ? them : s));
}
