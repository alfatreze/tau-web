// Copies of the player's saved data (favorites, play counts, playlists, own themes) in this browser, made before every change to it.
// Same folders and names as Tau Omega's (crates/tau-core/src/user_state/card.rs), so the library page's engine finds, adds to and thins out the same copies.
import { ascii, latin1, hex8, same, sha256 } from './bytes.js';
import { read, BANK } from './user-file.js';

const NAME = 'tau/alfatreze.TAU', KEEP = 20, DAYS = 30, DAY = 86400;
const memory = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('tau-library', { create: true });
async function folder(root) { let d = await (root ?? await memory()); for (const p of ['user-state', 'files', `${NAME.replace(/[^A-Za-z0-9]/g, '_')}-${(await sha256(ascii(NAME))).slice(0, 6)}`]) d = await d.getDirectoryHandle(p, { create: true }); return d; }
const names = async d => { const out = []; for await (const [n, h] of d.entries()) if (h.kind === 'file' && /^\d+-[0-9a-f]{8}-[0-9a-f]{16}\.bin$/.test(n)) out.push(n); return out.sort(); };
const bytes = async (d, n) => new Uint8Array(await (await (await d.getFileHandle(n)).getFile()).arrayBuffer());

/* a file TAU has not written to yet holds nothing to keep */
export const worthKeeping = b => [0, BANK].some(at => latin1(b.subarray(at, at + 4)) === 'TUSR');
/* Copies b and reads the copy back; throws when that fails. root: the folder for it (the tests give their own) */
export async function keepCopy(b, root, now = Math.floor(Date.now() / 1000)) {
  const d = await folder(root), tail = `-${hex8(read(b).build)}-${(await sha256(b)).slice(0, 16)}.bin`, name = String(now).padStart(12, '0') + tail, had = (await names(d)).filter(n => n.endsWith(tail));
  const w = await (await d.getFileHandle(name, { create: true })).createWritable(); try { await w.write(b); await w.close(); } catch (e) { await w.abort?.().catch(() => {}); throw e; }
  if (!same(await bytes(d, name), b)) throw new Error('The copy did not read back the same');
  for (const n of had) if (n !== name) await d.removeEntry(n);             // the same content again: only the newest name stays
  const days = new Set(); let kept = 0;
  for (const n of (await names(d)).reverse()) { const day = Math.floor(parseInt(n, 10) / DAY), first = !days.has(day) && Math.floor(now / DAY) - day < DAYS; days.add(day); if (kept < KEEP || first) kept++; else await d.removeEntry(n); }
}
/* newest first: { time: Date, data } */
export async function copies(root) { const d = await folder(root), out = []; for (const n of (await names(d)).reverse()) out.push({ time: new Date(parseInt(n, 10) * 1000), data: await bytes(d, n) }); return out; }
