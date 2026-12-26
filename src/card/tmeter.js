// The meter package (.tmeter): port of tau-alpha tools/meter_package.py. Nothing in a package is ever executed here; the bytes are only read and compared.
import { crc32, view, sha256 } from './bytes.js';
import { packHeader, descInfo, previewOk, windowOk, validId, WINDOW, PACK_HDR, FLAG, BinError } from './meter-bin.js';

export const LIMIT = 4 * 1024 * 1024, WINAMP_BARS = '7dddfe63121e904843088c075cc28ce9';
const REQUIRED = ['meter.json', 'meter.bin', 'README.md', 'LICENSE'];
const FIELDS = ['schema', 'id', 'name', 'version', 'author', 'licence', 'homepage', 'abi', 'tau_min', 'params_rev', 'files', 'signature'];
const ALLOWED = /^(meter\.json|meter\.bin|README\.md|LICENSE|preview\.png|presets\/index\.tpi|presets\/p\d+\.tpr|source\/[^/\\\0].*)$/;
const commas = n => n.toLocaleString('en-US');

async function inflate(data, size) {
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), out = new Uint8Array(size); let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; if (n + value.length > size) { await reader.cancel().catch(() => {}); throw new Error('longer than it says'); } out.set(value, n); n += value.length; }
  if (n !== size) throw new Error('shorter than it says');
  return out;
}
/* -> { files: Map(name -> bytes), why: [reason] }; limits and paths are checked before anything is unpacked */
export async function unzip(b, limit = LIMIT) {
  const why = [], files = new Map(), bad = () => ({ files, why: [...why, 'This is not a usable zip file'] });
  if (b.length > limit) why.push(`The package is ${commas(b.length)} bytes: the limit is ${limit >> 20} MiB (${commas(limit)} bytes)`);
  const d = view(b), u16 = o => d.getUint16(o, true), u32 = o => d.getUint32(o, true);
  let e = b.length - 22; const low = Math.max(0, e - 65535);
  while (e >= low && !(u32(e) === 0x06054b50 && e + 22 + u16(e + 20) === b.length)) e--;
  if (e < low || u16(e + 4) || u16(e + 6) || u16(e + 8) !== u16(e + 10)) return bad();
  let o = u32(e + 16); if (o + u32(e + 12) !== e) return bad();
  const list = [], names = new Map(); let declared = 0;
  for (let i = u16(e + 10); i--;) {
    if (o + 46 > e || u32(o) !== 0x02014b50) return bad();
    const nl = u16(o + 28), next = o + 46 + nl + u16(o + 30) + u16(o + 32); if (next > e) return bad();
    const name = new TextDecoder().decode(b.subarray(o + 46, o + 46 + nl)), f = { name, flags: u16(o + 8), method: u16(o + 10), crc: u32(o + 16), csize: u32(o + 20), size: u32(o + 24), at: u32(o + 42) };
    o = next; if (name.endsWith('/')) continue;
    list.push(f); declared += f.size; names.set(name, (names.get(name) || 0) + 1);
  }
  if (o !== e) return bad();
  if (declared > limit) why.push(`The files inside add up to ${commas(declared)} bytes: the limit is ${limit >> 20} MiB (${commas(limit)} bytes)`);
  for (const [n, c] of names) {
    if (c > 1) why.push(`${n} appears twice in the package`);
    const parts = n.split('/');
    if (n.startsWith('/') || /^[A-Za-z]:/.test(n)) why.push(`The path ${n} is absolute: every file must be inside the package`);
    else if (parts.includes('..')) why.push(`The path ${n} goes outside the package`);
    else if (/[\\\0]/.test(n) || parts.includes('')) why.push(`The path ${n} is not a plain relative path`);
  }
  if (why.length) return { files, why };
  for (const f of list) {
    try {
      if (f.flags & 1) throw new Error('it is encrypted');
      if (f.at + 30 > b.length || u32(f.at) !== 0x04034b50) throw new Error('no local header');
      const s = f.at + 30 + u16(f.at + 26) + u16(f.at + 28); if (s + f.csize > b.length) throw new Error('it runs past the end');
      const raw = b.subarray(s, s + f.csize); let data;
      if (f.method === 0) { if (f.csize !== f.size) throw new Error('sizes differ'); data = raw.slice(); } else if (f.method === 8) data = await inflate(raw, f.size); else throw new Error('unknown compression');
      if (crc32(data) !== f.crc) throw new Error('its checksum does not match');
      files.set(f.name, data);
    } catch (x) { why.push(`${f.name} cannot be read from the zip (${x.message})`); }
  }
  return { files, why };
}
function checkManifest(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return ['meter.json is not a JSON object'];
  const why = [], has = k => Object.hasOwn(m, k), str = v => typeof v === 'string';
  for (const k of FIELDS) if (!has(k) && k !== 'homepage' && k !== 'tau_min') why.push(`meter.json has no "${k}"`);
  if (has('schema') && m.schema !== 1) why.push('meter.json uses a schema this site does not know (it reads schema 1)');
  if (has('id') && !validId(m.id)) why.push('The id is not 32 lower-case hex digits');
  if (has('name') && !(str(m.name) && /^[\x20-\x7e]{1,23}$/.test(m.name))) why.push('The name must be 1 to 23 printable ASCII characters');
  for (const k of ['author', 'licence']) if (has(k) && !(str(m[k]) && m[k].trim())) why.push(`"${k}" must be a non-empty text`);
  for (const k of ['homepage', 'source']) if (has(k) && !str(m[k])) why.push(`"${k}" must be a link`);
  if (has('version') && !(str(m.version) && /^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(m.version) && m.version.split('.').every(x => +x < 65536))) why.push('The version is not major.minor.patch');
  if (has('abi') && !(str(m.abi) && /^\d{1,3}\.\d{1,3}$/.test(m.abi))) why.push('"abi" is not major.minor');
  if (m.tau_min != null && !(str(m.tau_min) && /^\d{1,3}\.\d{1,3}(\.\d{1,5})?$/.test(m.tau_min))) why.push('"tau_min" is not major.minor');
  if (has('params_rev') && !(Number.isInteger(m.params_rev) && m.params_rev >= 0 && m.params_rev <= 0xFFFF)) why.push('"params_rev" must be a whole number from 0 to 65535');
  if (has('files') && !(m.files && typeof m.files === 'object' && !Array.isArray(m.files) && Object.values(m.files).every(str))) why.push('"files" must map each file name to its SHA-256');
  if (m.signature != null) why.push('The package has a signature, which cannot be checked yet: it must be null');
  return why;
}
function checkPack(p, m) {
  let h; try { h = packHeader(p); } catch (e) { return [`meter.bin is not a valid meter (${e.message})`]; }
  const why = [], im = p.subarray(PACK_HDR, PACK_HDR + h.size);
  if (p.length !== PACK_HDR + h.size) why.push(`meter.bin has ${p.length - PACK_HDR - h.size} bytes after its image`);
  if (crc32(p.subarray(PACK_HDR)) !== h.crc) why.push('meter.bin: its image does not match the checksum in its header');
  if (!windowOk(h.size, h.psOff, h.psSize)) why.push('meter.bin does not fit the 64 KiB window a meter runs in');
  if (h.origin !== WINDOW) why.push('meter.bin is linked for another address, not for the meter window');
  if (typeof m.abi === 'string' && /^\d{1,3}\.\d{1,3}$/.test(m.abi)) { const [a, b] = m.abi.split('.').map(Number); if ((a << 8 | b) !== h.abi) why.push(`The manifest says abi ${m.abi} but meter.bin needs abi ${h.abi >> 8}.${h.abi & 255}`); }
  if (!why.length) { try { if (!previewOk(descInfo(im).preview)) why.push('meter.bin: its preview is not 56 x 32 pixels in at most 1 KiB'); } catch (e) { if (!(e instanceof BinError)) throw e; why.push(`meter.bin: its descriptor is not valid (${e.message})`); } }
  return why;
}
/* -> { ok, why: [reason], manifest, files, entry, sha256 }. `entry` goes straight into compose(). */
export async function readPackage(bytes) {
  const { files, why } = await unzip(bytes); let m = null;
  if (why.length) return { ok: false, why, manifest: null, files };
  const raw = files.get('meter.json'); let parsed = false;
  if (raw) try { m = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(raw)); parsed = true; } catch { why.push('meter.json is not valid JSON'); }
  for (const n of REQUIRED) if (!files.has(n)) why.push(`${n} is missing from the package`);
  for (const n of files.keys()) if (!ALLOWED.test(n)) why.push(`${n} is not part of a meter package`);
  if (parsed) {
    why.push(...checkManifest(m));
    const pins = m?.files && typeof m.files === 'object' && !Array.isArray(m.files) ? m.files : {};
    for (const [n, b] of files) { if (n === 'meter.json') continue; if (!Object.hasOwn(pins, n)) why.push(`${n} is not listed in meter.json`); else if (await sha256(b) !== pins[n]) why.push(`${n} does not match its SHA-256 in meter.json`); }
    for (const n of Object.keys(pins)) if (!files.has(n)) why.push(`meter.json lists ${n}, which is not in the package`);
    if (files.has('meter.bin')) why.push(...checkPack(files.get('meter.bin'), m || {}));
  }
  if (why.length) return { ok: false, why, manifest: m, files };
  const [a, b] = (m.tau_min || '0.0').split('.').map(Number), pack = files.get('meter.bin'), hasSource = [...files.keys()].some(n => n.startsWith('source/')) || !!m.source;
  const entry = { id: m.id, name: m.name, version: m.version.split('.').map(Number), pack, tauMin: a << 8 | b, flags: FLAG.visible | (m.id === WINAMP_BARS ? FLAG.fallback : 0) | (hasSource ? 0 : FLAG.binaryOnly), paramsRev: m.params_rev };
  return { ok: true, why, manifest: m, files, entry, abi: packHeader(pack).abi, info: descInfo(pack.subarray(PACK_HDR)), sha256: await sha256(bytes) };
}
