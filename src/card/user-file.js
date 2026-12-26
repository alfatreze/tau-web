// The player's own saved data, tau-user.bin: favorites, play counts, playlists and the themes made on the Pocket.
// Port of the writing half of tau-alpha fw2/cores/ustate_file_core.h; test/user-file.test.mjs compares it with that code byte for byte.
// The file holds two generations. A change is written as a new one over the older of the two; everything but the changed section is copied as it is, known or not.
import { crc32, view, latin1, ascii, pad4 } from './bytes.js';

export const BANK = 65536, SIZE = 2 * BANK, THEMES = 'UTHM';
const HDR = 32, SEC = 12, MAX_SECS = 16, FIXED = { FAVS: 2048, STAT: 4 + 3 * 16384, SOVF: 4096 }, KNOWN = ['FAVS', 'STAT', 'SOVF', 'PLST'];
const join = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const words = (...v) => { const out = new Uint8Array(4 * v.length), d = view(out); v.forEach((x, i) => d.setUint32(4 * i, x, true)); return out; };
const sum = (id, data) => crc32(join(ascii(id), words(data.length), data));

function generation(b) {
  const d = view(b), u32 = o => d.getUint32(o, true), count = d.getUint16(6, true), used = u32(16), version = d.getUint16(4, true), sections = [], sums = [];
  if (latin1(b.subarray(0, 4)) !== 'TUSR') return null; if (version > 1) return 'newer';
  if (version !== 1 || count > MAX_SECS || used > BANK - HDR || u32(20) || u32(24)) return null;
  let p = HDR; const end = HDR + used;
  for (let i = 0; i < count; i++) {
    if (p + SEC > end) return null; const id = latin1(b.subarray(p, p + 4)), len = u32(p + 4); if (len > end - p - SEC || id in FIXED && len !== FIXED[id] || sections.some(s => s.id === id)) return null;
    const data = b.slice(p + SEC, p + SEC + len); if (sum(id, data) !== u32(p + 8)) return null; sections.push({ id, data }); sums.push(u32(p + 8)); p += SEC + pad4(len);
  }
  return p === end && crc32(join(b.subarray(0, 28), words(...sums))) === u32(28) ? { seq: u32(8), build: u32(12), sections } : null;
}
/* -> { state: 'ok' | 'blank' | 'size' | 'newer' | 'damaged', at, seq, build, sections } ; blank: the Pocket made the file, TAU has not written to it yet */
export function read(b) {
  const none = state => ({ state, at: -1, seq: 0, build: 0, sections: [] }); if (b.length !== SIZE) return none('size');
  const g = [0, 1].map(i => generation(b.subarray(i * BANK, (i + 1) * BANK))); if (g.includes('newer')) return none('newer');
  if (!g[0] && !g[1]) return none(b.every(x => x === b[0]) && (b[0] === 0 || b[0] === 255) ? 'blank' : 'damaged');
  const at = g[0] && g[1] ? +((g[1].seq - g[0].seq | 0) > 0) : g[0] ? 0 : 1; return { state: 'ok', at, ...g[at] };
}
export const section = (f, id) => f.sections.find(s => s.id === id)?.data ?? null;
/* -> the file with one section replaced or added; null when it does not fit */
export function commit(b, id, data) {
  const f = read(b); if (f.state !== 'ok' && f.state !== 'blank') throw new Error('This file cannot be changed');
  const list = KNOWN.map(k => ({ id: k, data: section(f, k) ?? new Uint8Array(FIXED[k] ?? 0) })); list.push(...f.sections.filter(s => !KNOWN.includes(s.id)));
  const i = list.findIndex(s => s.id === id); if (i < 0) list.push({ id, data }); else list[i] = { id, data };
  const used = list.reduce((n, s) => n + SEC + pad4(s.data.length), 0); if (list.length > MAX_SECS || used > BANK - HDR) return null;
  const bank = new Uint8Array(BANK), d = view(bank), sums = []; let p = HDR;
  for (const s of list) { const c = sum(s.id, s.data); bank.set(join(ascii(s.id), words(s.data.length, c), s.data), p); sums.push(c); p += SEC + pad4(s.data.length); }
  bank.set(ascii('TUSR')); d.setUint16(4, 1, true); d.setUint16(6, list.length, true); bank.set(words(f.state === 'ok' ? f.seq + 1 >>> 0 : 1, f.build, used), 8); d.setUint32(28, crc32(join(bank.subarray(0, 28), words(...sums))), true);
  const out = b.slice(); out.set(bank, f.at === 0 ? BANK : 0); return out;
}
