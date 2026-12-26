// The meter file TAU reads (tau-meters.bin / tau-packs.bin, version 2). Port of tau-alpha tools/meter_bin.py; test/files.test.mjs compares the two byte for byte.
import { crc32, view, latin1, ascii, pad4, hex8 } from './bytes.js';

export const HDR = 40, TOC = 256, MAX_METERS = 64, MAX_BIN = 4456448, WINDOW = 0x24970000, WINDOW_SIZE = 0x10000, PACK_HDR = 48, MAX_NAME = 23;
const MAX_PREVIEW = 1024, PAL = 64, PIXELS = 56 * 32, MAX_PARAMS = 48;
export const FLAG = { visible: 1, fallback: 2, binaryOnly: 4 };
const ABI = tau => tau >= 0x0009 ? 0x0104 : 0x0102;                // the newest meter interface of a TAU version (0.9: 1.4, 0.8: 1.2)
export const NEWEST = 0x0009;
export const abiOf = pack => pack[4] | pack[5] << 8;
export const CODES = ['OK', 'SIZE', 'MAGIC', 'VERSION', 'CRC', 'COUNT', 'LAYOUT', 'ID', 'HASH', 'DUP', 'NAME', 'PACK', 'WINDOW', 'PREVIEW', 'RESERVED', 'ORIGIN', 'PARAMS', 'READ', 'DESC', 'FILECRC', 'NOFALLBACK'];
export class BinError extends Error { constructor(name, row = -1, msg = '') { super(`${name}${row >= 0 ? ` (row ${row})` : ''}${msg ? `: ${msg}` : ''}`); this.code = CODES.indexOf(name); this.codeName = name; this.row = row; } }

export const validId = s => typeof s === 'string' && /^[0-9a-f]{32}$/.test(s);
function validNameField(raw) { const n = raw.indexOf(0); return n >= 1 && n <= MAX_NAME && raw.slice(0, n).every(c => c >= 0x20 && c <= 0x7E) && !raw.slice(n).some(Boolean); }
export function previewOk(b) { if (b.length <= PAL || b.length > MAX_PREVIEW) return false; let n = 0; for (let i = PAL; i < b.length; i++) n += (b[i] & 31) + 1; return n === PIXELS; }
export const windowOk = (size, psOff, psSize) => size > 0 && size <= WINDOW_SIZE && psOff >= size && psOff <= WINDOW_SIZE && psSize <= WINDOW_SIZE - psOff;

export function packHeader(p) {
  if (p.length < PACK_HDR || latin1(p.subarray(0, 4)) !== 'TMPK') throw new BinError('PACK', -1, 'header');
  const d = view(p), u = o => d.getUint32(o, true), h = { abi: d.getUint16(4, true), size: u(8), origin: u(12), crc: u(20), bss: u(36), psOff: u(40), psSize: u(44) };
  if (h.size === 0 || PACK_HDR + h.size > p.length) throw new BinError('PACK', -1, 'size');
  return h;
}
export function descInfo(im) {
  const n = im.length; if (n < 48) throw new BinError('DESC', -1, 'no room for a descriptor');
  const v = view(im), tot = v.getUint32(n - 8, true);
  if (v.getUint32(n - 4, true) !== 0x31435344 || tot < 48 || tot > n || tot > 4096 || tot & 3) throw new BinError('DESC', -1, 'trailer');
  const d = im.subarray(n - tot), e = view(d);
  if (e.getUint32(0, true) !== 0x4353444D || e.getUint16(4, true) !== 3 || e.getUint16(6, true) !== tot) throw new BinError('DESC', -1, 'header');
  const nparams = d[8], cmds = e.getUint16(10, true), maxCycles = e.getUint32(16, true);
  if (nparams > MAX_PARAMS) throw new BinError('PARAMS');
  const nameO = e.getUint16(20, true), palO = e.getUint16(26, true), rleO = e.getUint16(28, true), rleN = e.getUint16(30, true), end = tot - 8;
  if (nameO >= end || palO < 40 || palO + PAL > end || rleO + rleN > end) throw new BinError('DESC', -1, 'offsets');
  const z = d.subarray(0, end).indexOf(0, nameO);
  if (z < 0 || !validNameField(d.subarray(nameO, z + 1))) throw new BinError('NAME');
  if (rleO !== palO + PAL) throw new BinError('PREVIEW', -1, 'palette and stream not contiguous');
  return { name: latin1(d.subarray(nameO, z)), nparams, cmds, maxCycles, preview: d.slice(palO, palO + PAL + rleN) };
}

/* entries: [{ id, name, version: [a, b, c], pack, tauMin, flags, paramsRev }] in list order -> the file's bytes */
export function compose(entries) {
  if (entries.length > MAX_METERS) throw new Error(`${entries.length} meters: the limit is ${MAX_METERS}`);
  const seen = new Set(), rows = entries.map(e => {
    if (!validId(e.id)) throw new Error(`The id ${e.id} is not 32 lower-case hex digits`);
    const h = parseInt(e.id.slice(0, 8), 16); if (seen.has(h)) throw new Error(`Two meters share the id hash ${hex8(h)}`); seen.add(h);
    if (!/^[\x20-\x7e]{1,23}$/.test(e.name)) throw new Error('A meter name is 1 to 23 printable ASCII characters');
    if (e.flags & ~7) throw new Error('Unknown flags');
    if (e.flags & FLAG.fallback && !(e.flags & FLAG.visible)) throw new Error('The built-in fallback meter cannot be hidden');
    const ph = packHeader(e.pack), im = e.pack.subarray(PACK_HDR);
    if (im.length !== ph.size) throw new Error(`${e.name}: bytes after the image`);
    if (crc32(im) !== ph.crc) throw new Error(`${e.name}: the image does not match its checksum`);
    if (ph.origin !== WINDOW) throw new Error(`${e.name} is linked for another address`);
    if (!windowOk(ph.size, ph.psOff, ph.psSize)) throw new Error(`${e.name} does not fit the 64 KiB window`);
    const di = descInfo(im); if (!previewOk(di.preview)) throw new Error(`${e.name}: the built-in preview is damaged`);
    return { e, h, ph, di };
  });
  const pvOff = HDR + TOC * rows.length; let p = pvOff;
  for (const r of rows) { r.po = p; p += pad4(r.di.preview.length); }
  const packsOff = p; for (const r of rows) { r.ko = p; p += pad4(r.e.pack.length); }
  const total = p + 4; if (total > MAX_BIN) throw new Error(`The meter file would be ${total} bytes: the limit is ${MAX_BIN}. Remove a meter first`);
  const out = new Uint8Array(total), d = view(out), w16 = (o, ...v) => v.forEach((x, i) => d.setUint16(o + 2 * i, x, true)), w32 = (o, ...v) => v.forEach((x, i) => d.setUint32(o + 4 * i, x, true));
  out.set(ascii('TPKB')); w16(4, 2, rows.length); w32(8, HDR, TOC * rows.length, pvOff, packsOff - pvOff, packsOff, total);
  rows.forEach(({ e, h, ph, di, po, ko }, i) => {
    const o = HDR + TOC * i;
    w32(o, h); out.set(ascii(e.id), o + 4); out.set(ascii(e.name), o + 44);
    w16(o + 68, ...e.version, ph.abi, e.tauMin, e.flags, e.paramsRev, di.nparams, di.cmds);
    w32(o + 88, di.maxCycles, ko, e.pack.length, ph.crc, ph.psSize, ph.bss, po, di.preview.length);
    out.set(di.preview, po); out.set(e.pack, ko);
  });
  w32(32, crc32(out.subarray(HDR, packsOff))); w32(total - 4, crc32(out.subarray(HDR, total - 4)));
  return out;
}

/* The full check of a version 2 file -> its rows; throws BinError with the player's own codes. */
export function parse(b) {
  if (b.length < 8) throw new BinError('SIZE');
  if (latin1(b.subarray(0, 4)) !== 'TPKB') throw new BinError('MAGIC');
  const d = view(b), u16 = o => d.getUint16(o, true), u32 = o => d.getUint32(o, true);
  if (u16(4) !== 2) throw new BinError('VERSION');
  if (b.length < HDR + 4 || b.length > MAX_BIN) throw new BinError('SIZE');
  const count = u16(6); if (count > MAX_METERS) throw new BinError('COUNT');
  const [tocOff, tocLen, pvOff, pvLen, packsOff, total, tocCrc, rsv] = [8, 12, 16, 20, 24, 28, 32, 36].map(u32);
  if (total !== b.length) throw new BinError('SIZE');
  if (tocOff !== HDR || tocLen !== TOC * count || pvOff !== HDR + tocLen || packsOff !== pvOff + pvLen || packsOff & 3 || packsOff + 4 > total) throw new BinError('LAYOUT');
  if (rsv) throw new BinError('RESERVED');
  if (crc32(b.subarray(HDR, packsOff)) !== tocCrc) throw new BinError('CRC');
  const end = total - 4, rows = [];
  for (let i = 0; i < count; i++) {
    const o = HDR + TOC * i, r = b.subarray(o, o + TOC), id = latin1(r.subarray(4, 36)), n16 = x => u16(o + x), n32 = x => u32(o + x);
    if (!validId(id) || r.subarray(36, 44).some(Boolean)) throw new BinError('ID', i);
    if (n32(0) !== parseInt(id.slice(0, 8), 16)) throw new BinError('HASH', i);
    if (!validNameField(r.subarray(44, 68))) throw new BinError('NAME', i);
    const flags = n16(78); if (flags & ~7 || n16(86) || r.subarray(120).some(Boolean)) throw new BinError('RESERVED', i);
    if (n16(82) > MAX_PARAMS) throw new BinError('PARAMS', i);
    const [packOff, packSize, packCrc, pstate, bss, prevOff, prevLen] = [92, 96, 100, 104, 108, 112, 116].map(n32);
    if (packSize < PACK_HDR || packOff & 3 || packOff < packsOff || packOff > end || packSize > end - packOff) throw new BinError('PACK', i);
    if (packSize - PACK_HDR > WINDOW_SIZE || pstate > WINDOW_SIZE || packSize - PACK_HDR + pstate > WINDOW_SIZE) throw new BinError('WINDOW', i);
    if (prevOff < pvOff || prevOff > packsOff || prevLen > packsOff - prevOff || !previewOk(b.subarray(prevOff, prevOff + prevLen))) throw new BinError('PREVIEW', i);
    rows.push({ id, name: latin1(r.subarray(44, 44 + r.subarray(44, 68).indexOf(0))), version: [n16(68), n16(70), n16(72)], abi: n16(74), tauMin: n16(76), flags, paramsRev: n16(80), packOff, packSize, packCrc, pstate, bss, preview: b.slice(prevOff, prevOff + prevLen) });
  }
  const seen = new Set(); rows.forEach((r, i) => { const h = r.id.slice(0, 8); if (seen.has(h)) throw new BinError('DUP', i); seen.add(h); });
  if (crc32(b.subarray(HDR, end)) !== u32(end)) throw new BinError('FILECRC');
  rows.forEach((r, i) => {
    const p = b.subarray(r.packOff, r.packOff + r.packSize); if (latin1(p.subarray(0, 4)) !== 'TMPK') throw new BinError('PACK', i);
    const h = view(p), g = o => h.getUint32(o, true);
    if (g(8) + PACK_HDR !== r.packSize || h.getUint16(4, true) !== r.abi || g(20) !== r.packCrc || g(44) !== r.pstate || g(36) !== r.bss) throw new BinError('PACK', i);
    if (!windowOk(g(8), g(40), g(44))) throw new BinError('WINDOW', i);
    if (g(12) !== WINDOW) throw new BinError('ORIGIN', i);
  });
  return rows;
}
/* A file on a card -> entries for compose(), nothing lost: order, hidden flags and versions stay. */
export const entriesOf = b => parse(b).map(r => ({ id: r.id, name: r.name, version: r.version, pack: b.slice(r.packOff, r.packOff + r.packSize), tauMin: r.tauMin, flags: r.flags, paramsRev: r.paramsRev }));
/* '' = this TAU can run it, else the reason */
export function needs(abi, tauMin, tau) {
  if (abi >> 8 !== ABI(tau) >> 8 || (abi & 255) > (ABI(tau) & 255)) return 'needs a newer TAU (meter interface ' + (abi >> 8) + '.' + (abi & 255) + ')';
  return tauMin > tau ? `needs TAU ${tauMin >> 8}.${tauMin & 255} or newer` : '';
}
