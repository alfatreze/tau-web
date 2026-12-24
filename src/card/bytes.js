// Small byte helpers shared by the browser, the Worker and the tests.
const table = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
export function crc32(bytes) { let c = 0xFFFFFFFF; for (let i = 0; i < bytes.length; i++) c = table[(c ^ bytes[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
export const view = b => new DataView(b.buffer, b.byteOffset, b.byteLength);
export const latin1 = b => { let s = ''; for (const c of b) s += String.fromCharCode(c); return s; };
export const ascii = s => Uint8Array.from(s, c => c.charCodeAt(0));
export const pad4 = n => (n + 3) & ~3;
export const hex8 = n => (n >>> 0).toString(16).padStart(8, '0');
export async function sha256(bytes) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join(''); }
export const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
export function concat(parts) { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; }
