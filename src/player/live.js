// One running player on a canvas, with Pocket buttons.
import { load, KEY, W, H } from './screens.mjs';
import { meterFile } from '../card/install.js';
import { WORDS, LANGUAGES } from './sample.js';
import front from '../data/pocket-front.json' with { type: 'json' };
const base = import.meta.env?.BASE_URL ?? './', get = async (n, how) => { const r = await fetch(`${base}player/${n}`); if (!r.ok) throw new Error('The preview could not be loaded'); return how === 'json' ? r.json() : new Uint8Array(await r.arrayBuffer()); };
const once = {};
/* dir: '' the released player, 'next/' the coming one */
export const files = (dir = '') => once[dir] ??= Promise.all([get(dir + 'screens.wasm').then(b => WebAssembly.compile(b)), get(dir + 'tau-packs.bin'), get('cover.timg'), get('presets.json', 'json')]).then(([wasm, packs, cover, pre]) => ({ wasm, packs, cover, presets: Object.fromEntries(Object.entries(pre).map(([k, v]) => [k, new Uint8Array(v)])) })).catch(e => { delete once[dir]; throw e; });
/* extra: checked packages (readPackage) to add to the seven built-in meters */
export async function player(extra = [], dir = '') {
  const f = await files(dir), s = await load(f.wasm), presets = { ...f.presets };
  for (const p of extra) for (const [n, b] of p.files) if (n.startsWith('presets/')) presets[`tau-presets/${p.entry.id.slice(0, 8)}/${n.slice(8)}`] = b;
  if (!s.boot({ meters: extra.length ? meterFile(f.packs, extra) : f.packs, cover: f.cover, presets })) throw new Error('The player refused the meter list');
  if (dir) for (let i = 0; i < 64; i++) s.file('/lyrics/' + String(i).padStart(2, '0'), WORDS);
  return s;
}
/* The menu language of the coming version: v counts through LANGUAGES */
export async function speak(s, v) { const code = LANGUAGES[v][0]; if (code) { s.words ??= {}; const n = `tau-lang-${code}.bin`; if (!s.words[code]) { const b = await get(`next/lang/${n}`); if (!s.file(n, b)) throw new Error('This language could not be loaded.'); s.words[code] = true; } } s.x.scr_lang(v); s.run(260); }
const small = typeof document === 'undefined' ? null : Object.assign(document.createElement('canvas'), { width: W, height: H }), big = small && document.createElement('canvas');
/* data-sharp="fit": the canvas has the page's real pixels, and the picture is first enlarged in whole steps, so every line of the small text survives. data-sharp="2": always twice as large. */
export function paint(canvas, s) {
  const pic = new ImageData(s.pixels(), W, H), c = canvas.getContext('2d'), how = canvas.dataset?.sharp;
  if (!how) { if (canvas.width !== W) { canvas.width = W; canvas.height = H; } return c.putImageData(pic, 0, 0); }
  const w = how === 'fit' ? Math.max(200, Math.min(1600, Math.round(canvas.clientWidth * (window.devicePixelRatio || 1)))) : W * how, h = Math.round(w * H / W);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  small.getContext('2d').putImageData(pic, 0, 0); c.imageSmoothingQuality = 'high';
  const k = Math.ceil(w / W); if (k === 1 || w === W * k) { c.imageSmoothingEnabled = k === 1; return c.drawImage(small, 0, 0, w, h); }
  if (big.width !== W * k) { big.width = W * k; big.height = H * k; } const b = big.getContext('2d'); b.imageSmoothingEnabled = false; b.drawImage(small, 0, 0, W * k, H * k); c.imageSmoothingEnabled = true; c.drawImage(big, 0, 0, w, h);
}
/* The button that shows only the screen part of the Pocket, larger. */
export function closeUp(button, figure) { button.addEventListener('click', () => { const on = figure.classList.toggle('is-close'); button.setAttribute('aria-pressed', String(on)); button.textContent = on ? 'Whole Pocket' : 'Larger screen'; }); }
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export class Live {
  constructor(canvas) { this.canvas = canvas; this.s = null; this.keys = 0; this.wanted = !calm.matches; this.seen = true; this.last = 0; this.raf = 0; new IntersectionObserver(([e]) => { this.seen = e.isIntersecting; this.wake(); }).observe(canvas); document.addEventListener('visibilitychange', () => this.wake()); }
  set(s) { this.s = s; this.draw(); this.wake(); }
  play(on) { this.wanted = on; this.wake(); }
  draw() { if (this.s) paint(this.canvas, this.s); }
  wake() { if (!this.raf && this.s && this.seen && !document.hidden && (this.wanted || this.keys)) { this.last = performance.now(); this.raf = requestAnimationFrame(t => this.tick(t)); } }
  tick(t) {
    this.raf = 0; if (!this.s) return; const ms = Math.min(50, Math.max(1, Math.round(t - this.last))); this.last = t; this.s.step(ms, this.keys); this.draw(); this.onframe?.();
    if (this.seen && !document.hidden && (this.wanted || this.keys)) this.raf = requestAnimationFrame(x => this.tick(x));
  }
  key(name, down) { if (down) this.keys |= KEY[name]; else this.keys &= ~KEY[name]; if (!this.wanted && !down && this.s) { this.s.run(260, this.keys); this.draw(); } this.wake(); }
}
const third = (dx, dy) => { const d = front.dpad, w = d.width / 3, h = d.height / 3; return { left: d.left + w * dx, top: d.top + h * dy, width: w, height: h }; };
const AT = { ...front, up: third(1, 0), left: third(0, 1), right: third(2, 1), down: third(1, 2) };      // where each button is on the picture, in percent
const PAD = [['l1', 'L', 'Shoulder left (on the back of the Pocket)'], ['up', '▲', 'Up'], ['r1', 'R', 'Shoulder right (on the back of the Pocket)'], ['left', '◀', 'Left'], ['down', '▼', 'Down'], ['right', '▶', 'Right'], ['x', 'X', 'X'], ['y', 'Y', 'Y'], ['a', 'A', 'A'], ['b', 'B', 'B'], ['select', 'SELECT', 'Select'], ['start', 'START', 'Start']];
const BOARD = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', a: 'a', b: 'b', x: 'x', y: 'y', l: 'l1', r: 'r1', Enter: 'start', Backspace: 'select' };
export function pad(live, root) {
  root.classList.add('pad'); root.setAttribute('role', 'group'); root.setAttribute('aria-label', 'Pocket buttons');
  for (const [k, face, label] of PAD) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = face; b.className = 'pad-' + k; b.setAttribute('aria-label', label); b.title = label; let held = false;
    if (AT[k]) for (const n of ['left', 'top', 'width', 'height']) b.style[n] = AT[k][n] + '%'; if (k === 'select' || k === 'start') { const s = document.createElement('span'); s.textContent = face; b.replaceChildren(s); }
    const up = () => { if (held) { held = false; live.key(k, false); b.classList.remove('is-down'); } };
    b.addEventListener('pointerdown', e => { if (e.button) return; try { b.setPointerCapture(e.pointerId); } catch { /* a click made by a script has no pointer */ } held = true; b.classList.add('is-down'); live.key(k, true); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) b.addEventListener(n, up);
    b.addEventListener('click', e => { if (e.detail === 0) { live.key(k, true); setTimeout(() => live.key(k, false), 70); } });         // from the keyboard
    root.append(b);
  }
  const c = live.canvas; c.tabIndex = 0;
  c.addEventListener('keydown', e => { const k = BOARD[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (!k || e.metaKey || e.ctrlKey || e.altKey) return; e.preventDefault(); if (!e.repeat) live.key(k, true); });
  c.addEventListener('keyup', e => { const k = BOARD[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (k) live.key(k, false); }); c.addEventListener('blur', () => { live.keys = 0; });
}
