import './style.css';
import './meters.css';
import { checkMeterArchive } from './meter-package.js';

const catalog = 'https://github.com/alfatreze/tau-alpha-meters';
const revision = '88234d56c9ad95a0a377deaa3e5ba01cb53c1199';
const meters = [
  ['Winamp Bars', 'winamp_bars', '7dddfe63121e904843088c075cc28ce9', 'Spectrum columns with peak caps.'],
  ['Winamp Scope', 'winamp_scope', '143acb80cbcd1b08b84c2661eeab3414', 'A waveform trace with a fading trail.'],
  ['Master VU', 'vu_master', '0d8c03d3a2770c1aac2dc6abbc222afd', 'Stereo levels and peak response.'],
  ['Chladni', 'chladni', '7471cc214987407c0b03917f27923179', 'Interference patterns that move with the audio.'],
  ['Layered Wave', 'layered_wave', '5812803445b81ffae735527099ef6793', 'Stacked waves with a scrolling view.'],
  ['Waterfall Grid', 'waterfall_grid', '17e607764b83b9372452eda124ae763f', 'A scrolling grid of spectrum history.'],
  ['Sound Map', 'sound_map', '0c82d9f07f73f25d90ca54c8d39173ce', 'A view of stereo balance, loudness and brightness.'],
];

const grid = document.querySelector('#meter-catalog');
grid.innerHTML = meters.map(([name, key, id, description]) => `
  <li class="meter-card" data-meter="${key}">
    <button class="meter-card-preview" type="button" aria-label="Animate ${name} preview" aria-pressed="false" disabled>
      <canvas width="368" height="122" aria-hidden="true"></canvas>
      <span class="meter-card-placeholder" aria-hidden="true">Preview</span>
    </button>
    <div class="meter-card-copy"><h3>${name}</h3><p>${description}</p></div>
    <div class="meter-links"><a href="https://raw.githubusercontent.com/alfatreze/tau-alpha-meters/${revision}/dist/${id}.tmeter">Download .tmeter ↓</a>
    <a href="${catalog}/tree/${revision}/${key}">Source ↗</a></div>
  </li>`).join('');

const feature = document.querySelector('.meter-feature');
const heroCanvas = document.querySelector('#featured-meter');
const heroLabel = document.querySelector('#featured-label');
const previewStatus = document.querySelector('#meter-preview-status');
const pausePreviews = document.querySelector('#pause-previews');
const cards = new Map([...grid.children].map(card => [card.dataset.meter, card]));
const stills = new Map();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const featuredKeys = ['layered_wave', 'chladni', 'winamp_bars', 'waterfall_grid', 'winamp_scope', 'sound_map', 'vu_master'];
let worker, playlist, heroTimer, activeCard, hovered, focused, tapped;
let heroIndex = 0;
let heroVisible = true;
let paused = false;

const motionAllowed = () => !reducedMotion.matches && !paused && !document.hidden;
const send = message => worker?.postMessage(message);
function paint(canvas, frame) {
  canvas.getContext('2d').putImageData(new ImageData(frame.pixels, frame.width, frame.height), 0, 0);
  canvas.parentElement.classList.add('has-preview');
}
function showHero(live) {
  clearTimeout(heroTimer);
  const [key, preset] = playlist[heroIndex];
  send({ type: 'show', slot: 'hero', key, preset, live });
  if (live) {
    heroTimer = setTimeout(() => {
      heroIndex = (heroIndex + 1) % playlist.length;
      showHero(true);
    }, 5500);
  }
}
function syncCard() {
  const next = motionAllowed() ? (hovered ?? tapped ?? focused) : undefined;
  if (next === activeCard) return;
  if (activeCard) {
    const card = cards.get(activeCard);
    card.querySelector('button').setAttribute('aria-pressed', 'false');
    const still = stills.get(activeCard);
    if (still) paint(card.querySelector('canvas'), still);
  }
  activeCard = next;
  if (activeCard) {
    cards.get(activeCard).querySelector('button').setAttribute('aria-pressed', 'true');
    send({ type: 'show', slot: 'card', key: activeCard, preset: 0, live: true });
  } else send({ type: 'hide', slot: 'card' });
}
function syncMotion() {
  if (!playlist) return;
  pausePreviews.hidden = reducedMotion.matches;
  for (const [key, card] of cards) card.querySelector('button').disabled = !stills.has(key) || !motionAllowed();
  syncCard();
  if (heroVisible && motionAllowed()) showHero(true);
  else {
    clearTimeout(heroTimer);
    send({ type: 'hide', slot: 'hero' });
  }
}

for (const [key, card] of cards) {
  const button = card.querySelector('button');
  card.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse') { hovered = key; syncCard(); }
  });
  card.addEventListener('pointerleave', () => {
    if (hovered === key) { hovered = undefined; syncCard(); }
  });
  card.addEventListener('focusin', () => {
    if (card.querySelector(':focus-visible')) { focused = key; syncCard(); }
  });
  card.addEventListener('focusout', event => {
    if (!card.contains(event.relatedTarget) && focused === key) { focused = undefined; syncCard(); }
  });
  button.addEventListener('click', () => {
    if (hovered === key || focused === key) return;
    tapped = tapped === key ? undefined : key;
    syncCard();
  });
}
pausePreviews.addEventListener('click', () => {
  paused = !paused;
  pausePreviews.textContent = paused ? 'Resume previews' : 'Pause previews';
  syncMotion();
});
reducedMotion.addEventListener('change', syncMotion);
document.addEventListener('visibilitychange', syncMotion);
new IntersectionObserver(([entry]) => {
  heroVisible = entry.isIntersecting;
  syncMotion();
}).observe(feature);

function previewUnavailable() {
  worker?.terminate();
  playlist = undefined;
  clearTimeout(heroTimer);
  pausePreviews.hidden = true;
  for (const card of cards.values()) card.querySelector('button').disabled = true;
  previewStatus.textContent = 'Preview unavailable. The full editor and downloads are below.';
}

async function startPreviews() {
  const response = await fetch(`${import.meta.env.BASE_URL}meter-lab/meter_lab.html`);
  if (!response.ok) throw new Error('Meter Lab unavailable');
  const lab = new DOMParser().parseFromString(await response.text(), 'text/html');
  const registry = JSON.parse(lab.querySelector('#tau-data').textContent);
  const library = lab.querySelector('script:not([type])').textContent;
  worker = new Worker(new URL('./meter-preview.worker.js', import.meta.url));
  worker.addEventListener('error', previewUnavailable);
  worker.addEventListener('message', ({ data }) => {
    if (data.type === 'error') { previewUnavailable(); return; }
    if (data.type === 'ready') {
      playlist = [0, 1].flatMap(preset => featuredKeys
        .filter(key => data.presets[key][preset])
        .map(key => [key, preset]));
      pausePreviews.hidden = reducedMotion.matches;
      showHero(heroVisible && motionAllowed());
      return;
    }
    if (data.slot === 'hero') {
      paint(heroCanvas, data);
      previewStatus.hidden = true;
      const label = `${meters.find(([, key]) => key === data.key)[0]} · ${data.preset}`;
      if (heroLabel.textContent !== label) heroLabel.textContent = label;
    } else {
      const card = cards.get(data.key);
      if (data.slot === 'still') {
        stills.set(data.key, data);
        card.querySelector('button').disabled = !motionAllowed();
      }
      if ((data.slot === 'still' && activeCard !== data.key) || (data.slot === 'card' && activeCard === data.key)) {
        paint(card.querySelector('canvas'), data);
      }
    }
  });
  send({ type: 'init', registry, library, keys: [...cards.keys()] });
}
startPreviews().catch(previewUnavailable);

const input = document.querySelector('#meter-file');
const result = document.querySelector('#meter-check');
let checkedPackage = null;
let checkNumber = 0;
input.addEventListener('change', async () => {
  const check = ++checkNumber;
  const file = input.files[0];
  checkedPackage = null;
  if (!file) {
    result.textContent = 'Pick a .tmeter file to check its archive structure locally.';
    return;
  }
  result.textContent = 'Checking package…';
  try {
    await checkMeterArchive(file);
    if (check !== checkNumber) return;
    checkedPackage = file.name;
    result.textContent = 'Archive structure passed. Run SDK conformance to validate and preview the meter code.';
  } catch (error) {
    if (check === checkNumber) result.textContent = error.message;
  }
});

document.querySelector('#meter-submit').addEventListener('submit', event => {
  event.preventDefault();
  const value = id => document.getElementById(id).value.trim();
  const params = new URLSearchParams({
    title: `Meter submission: ${value('meter-name')}`,
    body: [
      `Source: ${value('meter-source')}`,
      `License: ${value('meter-license')}`,
      ...(checkedPackage ? [`Local archive check passed: ${checkedPackage}`] : []),
      '',
      '### SDK conformance, Pocket testing and download links',
      value('meter-notes'),
    ].join('\n'),
  });
  window.location.assign(`${catalog}/issues/new?${params}`);
});
