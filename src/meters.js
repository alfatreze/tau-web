import { h, $, api, save, link, problemsList } from './site/dom.js';
import { player, paint, Live, pad, calm, files, closeUp } from './player/live.js';
import { entriesOf } from './card/meter-bin.js';
import { show } from './player/views.js';
import { VIEW } from './player/screens.mjs';
import { readPackage, LIMIT } from './card/tmeter.js';
import { install } from './site/installer.js';
import { submitForm } from './site/submit.js';
import builtinIds from './data/builtin-meters.json' with { type: 'json' };

const revision = '88234d56c9ad95a0a377deaa3e5ba01cb53c1199', repo = 'https://github.com/alfatreze/tau-alpha-meters';
const BUILTIN = [
  ['Winamp Bars', 'winamp_bars', '7dddfe63121e904843088c075cc28ce9', 'Spectrum columns with peak caps.'], ['Winamp Scope', 'winamp_scope', '143acb80cbcd1b08b84c2661eeab3414', 'A waveform trace with a fading trail.'], ['VU Master', 'vu_master', '0d8c03d3a2770c1aac2dc6abbc222afd', 'Stereo levels and peak response.'],
  ['Chladni', 'chladni', '7471cc214987407c0b03917f27923179', 'Interference patterns that move with the audio.'], ['Layered Wave', 'layered_wave', '5812803445b81ffae735527099ef6793', 'Stacked waves with a scrolling view.'], ['Waterfall Grid', 'waterfall_grid', '17e607764b83b9372452eda124ae763f', 'A scrolling grid of spectrum history.'], ['Sound Map', 'sound_map', '0c82d9f07f73f25d90ca54c8d39173ce', 'Stereo balance, loudness and brightness on one map.']];

const live = new Live($('#screen')), now = $('#now'), motion = $('#motion'); let main;
pad(live, $('#pad')); closeUp($('#close'), $('.pocket')); const label = () => { motion.textContent = live.wanted ? 'Pause' : 'Play'; }; label();
motion.addEventListener('click', () => { live.play(!live.wanted); label(); }); calm.addEventListener('change', () => { live.play(!calm.matches); label(); });
live.onframe = () => { const n = live.s.meterName(live.s.state.meter); if (n && n !== now.textContent) now.textContent = n; };
const failed = s => s.state.fault ? 'This meter stopped with an error in the preview, so the player switched back to Winamp Bars.' : '';
function big(s, row) { s.view(VIEW.nowplaying); if (row != null) s.meter(row); s.run(300); live.set(s); now.textContent = s.meterName(s.state.meter); $('.player').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'center' }); }

/* one card: a still picture, which moves while someone points at it */
function card({ name, text, tag, still, make, actions }) {
  const canvas = h('canvas', { width: 400, height: 360, 'aria-hidden': 'true' }), shot = h('button', { type: 'button', class: 'shot', 'aria-label': `Open ${name} in the player` }, canvas), el = h('li', { class: 'card' }, shot, h('div', { class: 'copy' }, h('h3', {}, name), text ? h('p', {}, text) : null, tag ? h('p', { class: 'tag' }, tag) : null), h('div', { class: 'row' }, actions));
  let mini, stillPic, over = false;
  const begin = async () => { over = true; if (calm.matches || !stillPic) return; try { mini ??= new Live(canvas); if (!mini.s) { const s = await make(); show(s, viewOf(s)); mini.set(s); } mini.play(over); } catch { /* the still picture stays */ } };
  const end = () => { over = false; if (mini) { mini.play(false); mini.s = null; } if (stillPic) canvas.getContext('2d').putImageData(stillPic, 0, 0); };
  el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') begin(); }); el.addEventListener('pointerleave', end); shot.addEventListener('focus', () => { if (shot.matches(':focus-visible')) begin(); }); shot.addEventListener('blur', end);
  new IntersectionObserver(async ([e], o) => { if (!e.isIntersecting) return; o.disconnect(); try { await still(s => paint(canvas, s)); stillPic = canvas.getContext('2d').getImageData(0, 0, 400, 360); } catch { shot.replaceChildren(h('p', { class: 'small', style: 'padding:40px 16px' }, 'No preview')); } }, { rootMargin: '300px' }).observe(el);
  return { el, shot };
}
let stage; const shared = () => stage ??= player();
const viewOf = s => s.meterName(s.state.meter) === 'VU MASTER' ? 'nowplaying' : 'fullscreen';      // two thin bars: nothing to see in full screen
const fullStill = (s, row, done) => { s.meter(row); show(s, viewOf(s)); s.run(4200); done(s); };          // no waiting inside: the built-in cards share one player
$('#builtin').append(...BUILTIN.map(([name, key, id, text]) => {
  const row = async () => entriesOf((await files()).packs).findIndex(e => e.id === id);
  const c = card({ name, text, still: async done => fullStill(await shared(), await row(), done), make: async () => { const s = await player(); s.meter(await row()); return s; },
    actions: [h('a', { class: 'text-link', href: `https://raw.githubusercontent.com/alfatreze/tau-alpha-meters/${revision}/dist/${id}.tmeter` }, 'Download'), h('a', { class: 'text-link', href: `${repo}/tree/${revision}/${key}` }, 'Source ↗')] });
  c.shot.addEventListener('click', async () => { main ??= await player(); big(main, await row()); }); return c.el;
}));

{ // the eighth meter, on the coming version's own player
  const open = async () => { const s = await player([], 'next/'); let row = 0; for (let i = 0; i < s.state.meters; i++) if (s.meterName(i) === 'LYRICS') row = i; s.meter(row); s.x.scr_play(3, 7000); return s; };
  const c = card({ name: 'Lyrics', text: 'The words of the song, line by line when the file has times.', tag: 'TAU 0.9', still: async done => { const s = await open(); show(s, 'fullscreen'); s.run(1200); done(s); }, make: open, actions: [h('a', { class: 'text-link', href: './next.html#lyrics' }, 'Try it')] });
  c.shot.addEventListener('click', async () => big(await open())); $('#coming').append(c.el);
}
async function community() {
  const status = $('#community-status');
  try {
    const { items } = await api('items?kind=meter'); status.textContent = items.length ? '' : 'Nothing here yet. Yours could be the first.';
    $('#community').append(...items.map(it => {
      let pkg; const get = () => pkg ??= (async () => { const r = await fetch(`/api/file/${it.id}`); if (!r.ok) throw new Error('This meter could not be downloaded. Please try again.'); const p = await readPackage(new Uint8Array(await r.arrayBuffer())); if (!p.ok || p.sha256 !== it.sha256) throw new Error('This file arrived damaged. Please try again.'); return p; })().catch(e => { pkg = undefined; throw e; });
      const make = async () => { const s = await player([await get()]); s.meter(BUILTIN.length); return s; }, note = h('p', { class: 'small', role: 'status' });
      const c = card({ name: it.name, text: it.note, tag: [it.author && `by ${it.author}`, `v${it.version}`, it.licence].filter(Boolean).join(' · '), still: async done => fullStill(await make(), BUILTIN.length, done), make,
        actions: [h('button', { type: 'button', class: 'button button-primary', onclick: async () => { note.textContent = ''; try { install({ packages: [await get()] }); } catch (e) { note.textContent = e.message; } } }, 'Install'), h('a', { class: 'text-link', href: `/api/file/${it.id}` }, 'Download'), it.source ? link(it.source, 'Source ↗', 'text-link') : null, note] });
      c.shot.addEventListener('click', async () => { try { big(await make(), BUILTIN.length); } catch (e) { note.textContent = e.message; } }); return c.el;
    }));
  } catch (e) { status.textContent = `The community meters could not be loaded. ${e.message}`; }
}

const input = $('#own-file'), out = $('#own-result'), form = $('#submit-form'), about = $('#submit-file'), send = form.querySelector('[type=submit]'); let own;
input.addEventListener('change', async () => {
  own = undefined; send.disabled = true; form.hidden = true; const f = input.files[0]; out.replaceChildren(); if (!f) return;
  if (f.size > LIMIT) return out.replaceChildren(problemsList('The file is larger than 4 MiB.'));
  const bytes = new Uint8Array(await f.arrayBuffer()), p = await readPackage(bytes).catch(() => ({ ok: false, why: ['The file could not be read'] })); if (input.files[0] !== f) return;
  if (!p.ok) return out.replaceChildren(problemsList('This package did not pass the check.', p.why));
  let bad = ''; try { const s = await player([p]); let row = BUILTIN.length; for (let i = 0; i < s.state.meters; i++) if (s.meterName(i) === p.entry.name) row = i; s.meter(row); show(s, 'nowplaying'); s.run(1500); bad = failed(s); big(s, bad ? null : row); } catch (e) { bad = `The preview could not run it: ${e.message}`; }
  const trust = h('input', { type: 'checkbox', onchange: () => { go.disabled = !trust.checked; } }), go = h('button', { type: 'button', class: 'button button-primary', disabled: true, onclick: () => install({ packages: [p] }) }, 'Install on your Pocket');
  out.replaceChildren(h('p', { class: 'notice good' }, h('strong', {}, `${p.manifest.name} ${p.manifest.version}`), ` by ${p.manifest.author || 'unknown'}. The package is complete and well formed.`), bad ? h('p', { class: 'notice bad' }, bad) : '', h('p', { class: 'notice' }, h('strong', {}, 'Not reviewed. '), 'Nobody has looked at this meter. It is code that runs on your Pocket with full access to the player. Install it only if you trust whoever made it.'), h('label', { class: 'check' }, trust, 'I trust this meter.'), go);
  if (builtinIds.includes(p.manifest.id)) { out.append(h('p', { class: 'notice' }, 'This is a built-in meter, so it cannot be submitted.')); return; }
  own = { p, bytes }; send.disabled = false; form.hidden = false; about.className = 'notice good'; about.textContent = `Ready to submit: ${p.manifest.name} ${p.manifest.version}, ${p.manifest.licence || 'no licence named'}`; if (!form.elements.source.value) form.elements.source.value = /^https:/.test(p.manifest.source || '') ? p.manifest.source : '';
});
submitForm(form, async () => { if (!own) throw new Error('Choose and check your meter first.'); return { kind: 'meter', file: new Blob([own.bytes]) }; });

community();
player().then(s => { main = s; s.run(1200); if (!live.s) live.set(s); $('#screen-status').textContent = ''; }).catch(() => { $('#screen-status').textContent = 'The preview could not be loaded. Downloads still work.'; });
