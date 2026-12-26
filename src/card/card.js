// The Pocket's SD card in the browser. Based on Pocket World's card code (same author): choose, recognise and remember a card, then read and write only TAU's own files.
import { same, sha256 } from './bytes.js';
import { keepCopy, worthKeeping } from './copies.js';

export const CORE = 'alfatreze.TAU', COMMON = 'Assets/tau/common/', BIN = COMMON + 'tau-meters.bin', PACKS = `Assets/tau/${CORE}/tau-packs.bin`, PRESETS = COMMON + 'tau-presets/', USER = `Saves/tau/${CORE}/tau-user.bin`;
export const supported = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window;
/* why this page cannot open a card: [short, what to do] */
export function unsupported(w = window) {
  if (!w.isSecureContext) return ['This page was opened without https', 'Browsers only let a site work with folders over https. Open the same address with https:// in front.'];
  if (w.navigator.userAgentData?.mobile || /Android|iPhone|iPad/.test(w.navigator.userAgent)) return ['A phone or tablet cannot do this', 'Use Chrome, Edge or another Chromium browser on a computer.'];
  if (w.navigator.userAgentData?.brands?.some(b => b.brand === 'Chromium')) return ['Folder access is turned off in this browser', 'It is based on Chromium, but it does not let sites open folders. Look for "file system access" in its settings or flags, or use Chrome or Edge.'];
  return ['This browser cannot open an SD card', 'Use Chrome, Edge or another Chromium browser on a computer.'];
}

const store = fn => new Promise((ok, no) => {
  const open = indexedDB.open('tau-site', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('kv');
  open.onerror = () => no(open.error);
  open.onsuccess = () => { const r = fn(open.result.transaction('kv', 'readwrite').objectStore('kv')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); };
});
export const remembered = () => store(s => s.get('card')).catch(() => undefined);
const remember = h => store(s => s.put(h, 'card')).catch(() => {});

export async function choose() { const h = await window.showDirectoryPicker({ id: 'pocket-sd', mode: 'readwrite' }); const c = await Card.open(h); await remember(h); return c; }
/* The card used last time; ask = called from a click, so the browser may ask for permission again. */
export async function reopen(ask) {
  const h = await remembered(); if (!h) return null;
  if (await h.queryPermission({ mode: 'readwrite' }) !== 'granted' && !(ask && await h.requestPermission({ mode: 'readwrite' }) === 'granted')) return null;
  return Card.open(h);
}
/* needs: 'tau' = installing or updating TAU would help */
export class CardError extends Error { constructor(m, needs) { super(m); this.needs = needs; } }
export function explain(e) {
  if (e instanceof CardError) return e.message;
  const n = e?.name, m = String(e?.message || e);
  if (n === 'AbortError') return '';
  if (n === 'NotFoundError' || n === 'InvalidStateError') return 'The card could not be reached. It may have been unplugged. Connect it again and choose it once more.';
  if (n === 'NoModificationAllowedError' || n === 'NotAllowedError' || n === 'SecurityError') return 'The card cannot be written. Check the lock switch on the SD card, and allow this site to edit it when the browser asks.';
  if (n === 'QuotaExceededError' || /no space|disk full/i.test(m)) return 'The card is full. Remove something from it, then try again.';
  return m;
}
export class Card {
  constructor(root) { this.root = root; this.name = root.name || 'SD card'; }       // copies: another folder for the copies of saved data, for practice cards
  static async open(root) {
    const c = new Card(root), dirs = new Set(); for await (const [n, h] of root.entries()) if (h.kind === 'directory') dirs.add(n);
    if (!dirs.has('Cores') || !dirs.has('Assets')) throw new CardError('This does not look like a Pocket card: choose the card itself, the folder that contains "Cores" and "Assets".');
    return c;
  }
  async dir(path, create = false) { let d = this.root; for (const p of path.split('/').filter(Boolean)) d = await d.getDirectoryHandle(p, { create }); return d; }
  static split(path) { const i = path.lastIndexOf('/'); return [path.slice(0, i), path.slice(i + 1)]; }
  /* null = there is no such file; anything else that goes wrong is thrown, so a card that was pulled out never looks like an empty one */
  async read(path) {
    const [d, n] = Card.split(path);
    try { return new Uint8Array(await (await (await (await this.dir(d)).getFileHandle(n)).getFile()).arrayBuffer()); }
    catch (e) { if (e.name !== 'NotFoundError' && e.name !== 'TypeMismatchError') throw e; for await (const _ of this.root.entries()) return null; throw e; }
  }
  async write(path, bytes) {
    if (path.split('/').some(p => !p || p === '..' || p === '.')) throw new Error('Unsafe path');
    const [d, n] = Card.split(path), dir = await this.dir(d, true), w = await (await dir.getFileHandle(n, { create: true })).createWritable();
    try { await w.write(bytes); await w.close(); } catch (e) { await w.abort?.().catch(() => {}); throw e; }
    await dir.removeEntry('._' + n).catch(() => {});            // the hidden twin macOS leaves beside a file it copies
  }
  async remove(path) { const [d, n] = Card.split(path); await (await this.dir(d)).removeEntry(n); }
  /* What TAU on this card can do: { version, tau, slots } or null when it is not installed */
  async tau() {
    const core = await this.read(`Cores/${CORE}/core.json`), data = await this.read(`Cores/${CORE}/data.json`); if (!core || !data) return null;
    try {
      const version = JSON.parse(new TextDecoder().decode(core)).core.metadata.version, [a, b] = version.split('.').map(Number);
      return { version, tau: a << 8 | b, slots: new Set(JSON.parse(new TextDecoder().decode(data)).data.data_slots.map(s => s.filename)) };
    } catch { throw new CardError('The TAU files on this card are damaged. Install TAU again, then come back.', 'tau'); }
  }
}
/* A plan: { steps: [text], files: [{ path, before: bytes|null, after: bytes|null }] }. Nothing has been written yet.
   apply: checks that the card still is what the plan was made from, copies the saved data to this computer when it is about to change (no copy, no change), keeps the previous file as .prev, writes, reads back and compares; when anything fails every file goes back to what it was. */
export async function apply(card, plan, progress = () => {}, keep = b => keepCopy(b, card.copies)) {
  for (const f of plan.files) { const now = await card.read(f.path); if (!(now ? f.before && same(now, f.before) : !f.before)) throw new CardError('The card changed since it was read. Nothing was written: look at the changes again.'); }
  for (const f of plan.files) if (f.path === USER && f.before && worthKeeping(f.before)) try { await keep(f.before); } catch { throw new CardError('Your favorites, playlists and themes could not be copied to this computer first, so nothing was changed. A private window or a full disk can cause this.'); }
  const done = [];
  try {
    for (const [i, f] of plan.files.entries()) {
      progress(i, plan.files.length, f.path);
      if (f.before && f.keep) await card.write(f.path + '.prev', f.before);
      done.push(f);
      if (f.after) { await card.write(f.path, f.after); const back = await card.read(f.path); if (!back || await sha256(back) !== await sha256(f.after)) throw new CardError('What was read back from the card is not what was written.'); }
      else await card.remove(f.path);
    }
    progress(plan.files.length, plan.files.length, '');
  } catch (e) {
    let restored = true;
    for (const f of done.reverse()) try { if (f.before) await card.write(f.path, f.before); else if (await card.read(f.path)) await card.remove(f.path); } catch { restored = false; }
    const why = explain(e) || 'It was cancelled.';
    throw new CardError(restored ? `${why} The card is as it was before.` : `${why} The previous files could not be put back: connect the card and do this again before you use it.${plan.files.some(f => f.keep) ? ' Copies that end in .prev are in Assets/tau/common.' : ''}`);
  }
}
