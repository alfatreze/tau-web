import * as THREE from 'three';
import { loadHeroPocket } from './pocket-assembly.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import './style.css';

const app = document.querySelector('#app');

app.innerHTML = `
  <header class="site-header">
    <a class="brand" href="#top" aria-label="Tau home">τ<span>tau</span></a>
    <nav aria-label="Main navigation">
      <a href="#ecosystem">Ecosystem</a>
      <a href="#experience">Tau Alpha</a>
      <a href="./meters.html">Meter Lab</a>
      <a href="#releases">Downloads</a>
      <a href="./technical.html">Specifications</a>
    </nav>
    <a class="nav-cta" href="#start">Meet Tau <span aria-hidden="true">↗</span></a>
  </header>

  <main id="top">
    <section class="hero" aria-labelledby="hero-title">
      <div class="hero-copy">
        <p class="eyebrow">MUSIC, MADE PHYSICAL</p>
        <h1 id="hero-title">Keep your<br><em>Pocket</em> in tune.</h1>
        <p class="lede">Tau makes the Analogue Pocket feel like your favourite music player—then gives every part of the journey a home.</p>
        <div class="hero-actions">
          <a class="button button-primary" href="#ecosystem">Explore the system <span aria-hidden="true">↓</span></a>
          <button class="text-button" type="button" data-device-action="play" aria-pressed="false">Press play <span aria-hidden="true">→</span></button>
        </div>
      </div>
      <div class="device-stage" aria-label="Interactive 3D Pocket concept">
        <div class="stage-caption"><span class="status-dot"></span><span id="device-status" aria-live="polite">READY / TAP A TO PLAY</span></div>
        <div class="control-strip" id="control-strip" aria-label="Pocket controls">
          <select id="track-select" class="native-control" aria-hidden="true" tabindex="-1">
            <option value="empacotatron">Empacotatron</option>
            <option value="bright">Bright EDM loop</option>
            <option value="city">City loop</option>
            <option value="hyperton">Hyperton</option>
            <option value="plingy">Plingy loop</option>
          </select>
          <select id="meter-select" class="native-control" aria-hidden="true" tabindex="-1">
            <option value="wscope">Winamp scope</option>
            <option value="wbars">Winamp bars</option>
            <option value="chladni">Chladni</option>
          </select>
          <select id="pocket-colour" class="native-control" aria-hidden="true" tabindex="-1">
            <optgroup label="Classic"><option value="black">Black</option><option value="white">White</option><option value="glow">Glow</option><option value="silver">Silver</option></optgroup>
            <optgroup label="Pocket editions"><option value="indigo">Indigo</option><option value="red">Red</option><option value="green">Green</option><option value="blue">Blue</option><option value="yellow">Yellow</option><option value="pink">Pink</option><option value="orange">Orange</option></optgroup>
            <optgroup label="Transparent"><option value="trans_purple">Transparent purple</option><option value="trans_orange">Transparent orange</option><option value="trans_blue">Transparent blue</option><option value="trans_clear">Transparent clear</option><option value="trans_green" selected>Transparent green</option><option value="trans_red">Transparent red</option><option value="trans_smoke">Transparent smoke</option></optgroup>
            <optgroup label="Aluminum"><option value="aluminium_natural">Aluminum natural</option><option value="aluminium_noir">Aluminum noir</option><option value="aluminium_black">Aluminum black</option><option value="aluminium_indigo">Aluminum indigo</option></optgroup>
            <optgroup label="GBC"><option value="gbc_kiwi">GBC kiwi</option><option value="gbc_dandelion">GBC dandelion</option><option value="gbc_teal">GBC teal</option><option value="gbc_grape">GBC grape</option><option value="gbc_berry">GBC berry</option><option value="gbc_gold">GBC gold</option></optgroup>
          </select>
          <select id="render-select" class="native-control" aria-hidden="true" tabindex="-1">
            <option value="studio">Studio fidelity</option>
            <option value="glass">Glass / transmission</option>
            <option value="matte">Soft matte</option>
            <option value="noir">Noir contrast</option>
            <option value="specimen">Specimen wireframe</option>
          </select>
          <select id="light-select" class="native-control" aria-hidden="true" tabindex="-1">
            <option value="gallery">Gallery</option>
            <option value="theme">Follow finish</option>
            <option value="sunset">Sunset</option>
            <option value="midnight">Midnight</option>
            <option value="disco">Disco motion</option>
          </select>
        </div>
        <audio id="tau-audio" preload="metadata" src="./assets/music/empacotatron-loop.ogg"></audio>
        <canvas id="scope-canvas" aria-hidden="true"></canvas>
        <canvas id="pocket-canvas" tabindex="0" aria-label="Interactive Pocket player" aria-describedby="device-hint" aria-keyshortcuts="Space ArrowLeft ArrowRight ArrowUp ArrowDown X Y"></canvas>
        <p class="device-hint" id="device-hint">Drag to turn · tap a button<br>Keyboard: Space to play, arrows for track and volume, X for meter, Y for theme<br><a href="./model-lab.html">Explore the model lab ↗</a> · <a href="./assets/pocket-assembly/README.md">Model notes</a></p>
      </div>
      <div class="hero-footnote">FOR ANALOGUE POCKET<br>AND THE WAY YOU LISTEN.</div>
    </section>

    <section class="ticker" aria-label="Tau features"><span>YOUR LIBRARY</span><i></i><span>YOUR THEMES</span><i></i><span>YOUR POCKET</span><i></i><span>YOUR RULES</span><i></i></section>

    <section class="intro" id="ecosystem" aria-labelledby="intro-title">
      <p class="eyebrow">ONE MUSIC SYSTEM, FOUR WAYS IN</p>
      <h2 id="intro-title">Everything your<br>music needs. <em>Nothing it doesn’t.</em></h2>
      <p>From a first play to a perfectly prepared card, Tau is a small collection of purpose-built tools that keep the attention where it belongs: on the music.</p>
    </section>

    <section class="products" aria-label="Tau products">
      <article class="product-card alpha"><div class="card-top"><span>01</span><span>POCKET MUSIC PLAYER</span></div><div class="product-mark">τ<sup>α</sup></div><h3>Tau Alpha</h3><p>Play MP3 and FLAC with album art, playlists and Halcyon EQ. Seven live meters ship with Alpha, and you can add more with the meter SDK.</p><a href="#experience">Play it your way <span>↓</span></a></article>
      <article class="product-card omega"><div class="card-top"><span>02</span><span>DESKTOP COMPANION</span></div><div class="product-mark">τ<sup>ω</sup></div><h3>Tau Omega</h3><p>Build your music library, inspect Pocket and Game Bub cards, and manage cores, saves and artwork from your desktop.</p><a href="#omega">Keep it in sync <span>↓</span></a></article>
      <article class="product-card cart"><div class="card-top"><span>03</span><span>IN DEVELOPMENT</span></div><div class="product-mark">τ<sup>+</sup></div><h3>Tau Cart</h3><p>A thoughtful place for the new things your Pocket can become. Discover, choose and keep a collection you actually care about.</p><a href="#start">Follow its arrival <span>↗</span></a></article>
      <article class="product-card themes"><div class="card-top"><span>04</span><span>IN DEVELOPMENT</span></div><div class="product-mark">τ<sup>✦</sup></div><h3>Themes Repository</h3><p>Make Tau unmistakably yours. A living library of visual worlds, from the first boot screen to the last track at night.</p><a href="#start">See the palette <span>↗</span></a></article>
    </section>

    <section class="omega-feature" id="gallery" aria-labelledby="gallery-title">
      <div class="omega-image"><img loading="lazy" src="https://raw.githubusercontent.com/alfatreze/Tau-Gallery/0c738ae3/docs/images/tau-gallery-1.0-banner.png" alt="Tau Gallery on Analogue Pocket"><div class="omega-image-caption"><span>Tau Gallery</span><span>OPENFPGA PHOTO VIEWER</span></div></div>
      <div class="omega-copy">
        <p class="eyebrow">TAU GALLERY / ANALOGUE POCKET</p>
        <h2 id="gallery-title">Your photos.<br><em>Up close.</em></h2>
        <p class="omega-lede">Browse thumbnail grids, open a photo full-screen, and pan across the original detail. Gallery’s FPGA decoder reads the tiles you need as you zoom, even on photos with hundreds of megapixels.</p>
        <p>Rotate or mirror images, try crop masks and colour presets, and inspect EXIF details and histograms. Convert your originals on desktop first, then copy the generated library to the SD card.</p>
        <a class="button button-outline" href="#gallery-release">Get Tau Gallery ↓</a>
      </div>
    </section>

    <section class="omega-feature" id="omega" aria-labelledby="omega-title">
      <div class="omega-image"><img src="./assets/tau-omega-card-library.png" alt="Tau Omega desktop app showing its card library, known card and player-core overview"><div class="omega-image-caption"><span>τ<sup>ω</sup></span><span>MACOS / WINDOWS / LINUX</span></div></div>
      <div class="omega-copy">
        <p class="eyebrow">TAU OMEGA / DESKTOP COMPANION</p>
        <h2 id="omega-title">The whole card.<br><em>In clear view.</em></h2>
        <p class="omega-lede">Tau Omega is the calm, local place to prepare a Pocket card. It reads every core, maps every library, and lets you see the exact change before a single file moves.</p>
        <div class="omega-features">
          <article><span>01</span><div><h3>Start with what is there.</h3><p>Open a Pocket card or staging folder. See recognised Tau cores, index health, media roots and the things that need attention.</p></div></article>
          <article><span>02</span><div><h3>Review the plan, then act.</h3><p>Choose music, a destination core and your options. Omega makes the copy plan legible before you confirm it.</p></div></article>
          <article><span>03</span><div><h3>Leave a clean trail.</h3><p>Copies are verified, the library index is built last, and a local report records what happened—without uploading your music.</p></div></article>
          <article><span>04</span><div><h3>Your tools, inside each core.</h3><p>Supported music cores open straight to Music, with playlists, Meter Lab, Halcyon EQ and Appearance in their own tabs. Pin favourites, browse games in 3D Coverflow and read version notes before installing or rolling back.</p></div></article>
        </div>
        <div class="omega-local"><strong>LOCAL BY DEFAULT</strong><span>Sources stay read-only. No card write happens without a reviewed plan.</span></div>
      </div>
    </section>

    <section class="releases" id="releases" aria-labelledby="releases-title">
      <div class="releases-intro"><p class="eyebrow">DOWNLOADS / CURRENT BUILDS</p><h2 id="releases-title">Ready when<br><em>you are.</em></h2><p>Choose the Pocket build that fits your day, then add Tau Omega when you want the whole card in view.</p><span id="release-status" role="status">Checking GitHub for newer builds…</span></div>
      <div class="release-list">
        <article class="release-card alpha-release"><div class="release-heading"><span>τ<sup>α</sup></span><p>FOR ANALOGUE POCKET</p></div><h3>Tau Alpha</h3><p>Choose TAU for everyday listening or TAU Diagnostics for Check profiles, detailed counters and support reports. Both can read the same library.</p><div class="release-version"><span data-alpha-version>v0.7.5</span><span>POCKET CORE</span></div><div class="release-actions"><a class="button button-primary" data-alpha-normal href="https://github.com/alfatreze/Tau-Alpha/releases/download/v0.7.5/alfatreze.TAU_0.7.5_2026-11-23.zip">Download TAU <span>↓</span></a><a class="release-link" data-alpha-diagnostic href="https://github.com/alfatreze/Tau-Alpha/releases/download/v0.7.5/alfatreze.TAU_Diagnostics_0.7.5_2026-11-23.zip">Download Diagnostics <span>↓</span></a><a class="release-link" href="https://github.com/alfatreze/Tau-Alpha/releases/latest">Release notes ↗</a></div></article>
        <article class="release-card omega-release"><div class="release-heading"><span>τ<sup>ω</sup></span><p>FOR DESKTOP</p></div><h3>Tau Omega</h3><p>Installers for macOS, Windows and Linux. Use Omega 0.6.1 or later to update to Alpha 0.7.5 through Omega.</p><div class="release-version"><span data-omega-version>v0.6.4</span><span>DESKTOP</span></div><div class="release-actions"><a class="button button-outline" data-omega-download href="https://github.com/alfatreze/Tau-Omega/releases/tag/v0.6.4">Choose your installer ↗</a></div></article>
        <article class="release-card" id="gallery-release"><div class="release-heading"><span>τ<sup>G</sup></span><p>FOR ANALOGUE POCKET</p></div><h3>Tau Gallery</h3><p>Install the Pocket core and use the desktop converter to prepare your photos.</p><div class="release-version"><span data-gallery-version>v1.0.0</span><span>POCKET CORE</span></div><div class="release-actions"><a class="button button-primary" data-gallery-download href="https://github.com/alfatreze/Tau-Gallery/releases/download/v1.0.0/alfatreze.Tau_Gallery_1.0.0_2026-11-22.zip">Download core ↓</a><a class="release-link" data-converter-download href="https://github.com/alfatreze/Tau-Gallery/releases/tag/converter-v0.3.0">Converter 0.3.0 preview ↗</a></div></article>
      </div>
    </section>

    <section class="experience" id="experience" aria-labelledby="experience-title">
      <div>
        <p class="eyebrow">TAU ALPHA / ANALOGUE POCKET</p>
        <h2 id="experience-title">Your music.<br><em>On Pocket.</em></h2>
        <p class="lede">A dedicated openFPGA music player for your SD-card library, with album art, hardware EQ and live visualizers.</p>
        <a class="button button-outline" href="#alpha-setup">Set up Tau Alpha ↓</a>
      </div>
      <div class="experience-list">
        <article><span>01</span><h3>Browse the collection.</h3><p>Find music by artist, album or track. Bring your M3U playlists, shuffle the library or repeat a track. Tau remembers the last track and loads it paused when you come back.</p></article>
        <article><span>02</span><h3>Read the cover and the credits.</h3><p>Now Playing shows album art, tags and elapsed time. Long titles scroll, accented names display, and names outside the font’s coverage are transliterated while their originals are kept in the library data.</p></article>
        <article><span>03</span><h3>Listen at your pace.</h3><p>Play MP3 and gapless FLAC from the card. MP3 has separate speed and pitch-preserving tempo controls for spoken word. FLAC runs at 1×. ReplayGain can use track or album tags to even out levels.</p></article>
        <article><span>04</span><h3>Shape the sound and the screen.</h3><p>Halcyon EQ pairs eight loudness-matched presets with six controls and a live response curve. Choose TAU or OCEAN in light or dark mode, with four font styles and 19 accent colours.</p></article>
        <article><span>05</span><h3>Make the meters your own.</h3><p>Seven meters ship with Tau. In Settings → Meters, press A to select or X to preview and tune the highlighted meter. Load trusted SDK packs for a catalog of up to 64 meters, each with its own saved settings. <a href="./meters.html">Try the Meter Lab ↗</a></p></article>
        <article><span>06</span><h3>Find out what went wrong.</h3><p>About shows your version, card, library and meter settings status. Select + Start opens a support report you can capture in a screenshot. Use TAU Diagnostics for detailed Info, Check profiles and tests when troubleshooting.</p></article>
      </div>
    </section>

    <section class="experience" id="alpha-setup" aria-labelledby="alpha-setup-title">
      <div>
        <p class="eyebrow">GET STARTED / TAU ALPHA</p>
        <h2 id="alpha-setup-title">From card<br><em>to first play.</em></h2>
        <a class="button button-outline" href="#releases">Get the core ↓</a>
      </div>
      <div class="experience-list">
        <article><span>01</span><h3>Install TAU.</h3><p>Use Tau Omega, or merge the release’s Cores, Platforms and Assets folders into the root of your Pocket SD card. Keep your Saves folder and your existing music when updating.</p></article>
        <article><span>02</span><h3>Build the library.</h3><p>Use <a href="#omega">Tau Omega</a> to sync your MP3 and FLAC files and generate the library index. If the music is already on the card, the <a href="https://github.com/alfatreze/tau-alpha-pocket-sync">TAU Library plugin</a> for Pocket Sync 7.1+ or <a href="https://github.com/alfatreze/Tau-Alpha/blob/v0.7.5/docs/guide/MEDIA_AND_TOOLS.md">Alpha’s command-line tools</a> can prepare it.</p></article>
        <article><span>03</span><h3>Open TAU from Media.</h3><p>On Pocket, press Select for the library and Start for Settings. If the index is missing or unreadable, the player shows a recovery screen with a link to its built-in Help. <a href="./technical.html#pocket-controls">See Pocket controls ↗</a></p></article>
      </div>
    </section>

    <section class="built" id="built" aria-labelledby="built-title">
      <p class="eyebrow">BUILT FOR THE CURIOUS</p>
      <div class="built-grid"><h2 id="built-title">More feeling.<br><em>Less friction.</em></h2><div><p>Tau is a love letter to dedicated listening, but it is not nostalgia software. Under the hood, a RISC-V CPU and FPGA audio path keep playback stable while Tau’s own drawing and meter systems make the little screen feel alive.</p><a class="button button-outline" href="./technical.html">See what makes it tick <span>↗</span></a></div></div>
      <div class="stat-grid"><div><strong>MP3 + FLAC</strong><span>music, straight from your card</span></div><div><a class="stat-feature-link" href="./meters.html"><strong>7 BUILT-IN METERS ↗</strong><span>Explore the Meter Lab</span></a></div><div><strong>LOCAL FIRST</strong><span>your library stays yours</span></div></div>
    </section>

    <section class="closing" id="start"><p class="eyebrow">THIS IS YOUR INVITATION</p><h2>Turn the volume<br><em>toward yourself.</em></h2><a class="button button-primary" href="mailto:hello@tau.system?subject=Tau%20updates">Get Tau updates <span>↗</span></a></section>
  </main>
  <footer><a class="brand" href="#top">τ<span>tau</span></a><span>DESIGNED FOR LISTENING.</span><span>© 2026 TAU</span></footer>
`;

const status = document.querySelector('#device-status');
const releaseStatus = document.querySelector('#release-status');
const asset = (release, pattern) => release.assets.find(({ name }) => pattern.test(name))?.browser_download_url;
const alphaNormal = /^alfatreze\.TAU_\d.*\.zip$/i;
const alphaDiagnostic = /^alfatreze\.TAU[ _]Diagnostics?_\d.*\.zip$/i;
const galleryCore = /^alfatreze\.Tau_Gallery_\d.*\.zip$/i;
const stable = release => !release.draft && !release.prerelease;
const setLink = (name, url) => { document.querySelector(`[data-${name}]`).href = url; };
const setVersion = (name, version) => { document.querySelector(`[data-${name}-version]`).textContent = version; };

async function getReleases(project) {
  const response = await fetch(`https://api.github.com/repos/alfatreze/Tau-${project}/releases?per_page=20`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`GitHub returned ${response.status}`);
  return response.json();
}

Promise.allSettled([
  getReleases('Alpha').then(releases => {
    const release = releases.find(r => stable(r) && asset(r, alphaNormal) && asset(r, alphaDiagnostic));
    if (!release) return false;
    setVersion('alpha', release.tag_name);
    setLink('alpha-normal', asset(release, alphaNormal));
    setLink('alpha-diagnostic', asset(release, alphaDiagnostic));
    return true;
  }),
  getReleases('Omega').then(releases => {
    const release = releases.find(r => stable(r) && asset(r, /\.(dmg|msi|exe|deb|appimage)$/i));
    if (!release) return false;
    setVersion('omega', release.tag_name);
    setLink('omega-download', release.html_url);
    return true;
  }),
  getReleases('Gallery').then(releases => {
    const release = releases.find(r => stable(r) && asset(r, galleryCore));
    const converter = releases.find(r => !r.draft && r.tag_name.startsWith('converter-v') && asset(r, /\.(dmg|exe|deb|appimage)$/i));
    if (release) {
      setVersion('gallery', release.tag_name);
      setLink('gallery-download', asset(release, galleryCore));
    }
    if (converter) {
      setLink('converter-download', converter.html_url);
      document.querySelector('[data-converter-download]').textContent =
        `Converter ${converter.tag_name.slice('converter-v'.length)}${converter.prerelease ? ' preview' : ''} ↗`;
    }
    return Boolean(release && converter);
  }),
]).then(results => {
  releaseStatus.textContent = results.every(result => result.status === 'fulfilled' && result.value)
    ? 'Release links checked on GitHub.'
    : 'Showing saved links where GitHub could not confirm a release.';
});
const audio = document.querySelector('#tau-audio');
const tracks = {
  empacotatron: { title: 'EMPACOTATRON', artist: 'TAU SIGNALS', collection: 'POCKET TRANSMISSIONS', art: 'orbit', src: '/assets/music/empacotatron-loop.ogg' },
  bright: { title: 'BRIGHT EDM LOOP', artist: 'TAU SIGNALS', collection: 'POCKET TRANSMISSIONS', art: 'sunset', src: '/assets/music/bright-edm-loop.ogg' },
  city: { title: 'CITY LOOP', artist: 'TAU SIGNALS', collection: 'POCKET TRANSMISSIONS', art: 'city', src: '/assets/music/city-loop.mp3' },
  hyperton: { title: 'HYPERTON', artist: 'TAU SIGNALS', collection: 'POCKET TRANSMISSIONS', art: 'prism', src: '/assets/music/hyperton.mp3' },
  plingy: { title: 'PLINGY LOOP', artist: 'TAU SIGNALS', collection: 'POCKET TRANSMISSIONS', art: 'tiles', src: '/assets/music/plingy-loop.ogg' }
};
const trackKeys = Object.keys(tracks);
let currentTrack = tracks.empacotatron;
audio.volume = .72;
let autoAdvance = false;
const scopeCanvas = document.querySelector('#scope-canvas');
const scopeContext = scopeCanvas.getContext('2d');
const playControls = document.querySelectorAll('[data-device-action="play"]');
let audioContext, analyser, audioData, frequencyData;
const scopeSamples = 160;
const smoothedScope = new Float32Array(scopeSamples);
const scopeHistory = [];
const barLevels = new Float32Array(16);
const barPeaks = new Float32Array(16);
let meterMode = 'wscope';
let scopeTint = { r: 157, g: 255, b: 222 };
const initialiseAnalyser = () => {
  if (audioContext) return;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  audioContext = new AudioContextClass();
  analyser = audioContext.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = .88;
  audioData = new Uint8Array(analyser.frequencyBinCount);
  frequencyData = new Uint8Array(analyser.frequencyBinCount);
  const source = audioContext.createMediaElementSource(audio);
  source.connect(analyser);
  analyser.connect(audioContext.destination);
};
const updatePlaybackUI = () => {
  const playing = !audio.paused;
  status.textContent = playing ? `PLAYING / ${currentTrack.title}` : 'PAUSED / TAP A TO PLAY';
  playControls.forEach(control => {
    control.setAttribute('aria-pressed', String(playing));
    control.innerHTML = playing ? 'Stop playback <span aria-hidden="true">■</span>' : 'Press play <span aria-hidden="true">→</span>';
  });
};
const togglePlayback = async () => {
  if (audio.paused) {
    try { initialiseAnalyser(); await audioContext.resume(); await audio.play(); }
    catch { status.textContent = 'AUDIO UNAVAILABLE / TRY AGAIN'; return; }
  } else audio.pause();
  updatePlaybackUI();
};
document.addEventListener('click', (event) => {
  const control = event.target.closest('[data-device-action]');
  if (!control) return;
  if (control.dataset.deviceAction !== 'play') return;
  pocketModel?.press('A');
  togglePlayback();
  document.querySelector('.device-stage').classList.add('is-active');
  window.setTimeout(() => document.querySelector('.device-stage').classList.remove('is-active'), 420);
});
document.querySelector('#track-select').addEventListener('change', async (event) => {
  const wasPlaying = !audio.paused || autoAdvance;
  autoAdvance = false;
  currentTrack = tracks[event.target.value];
  audio.src = currentTrack.src; audio.load(); scopeHistory.length = 0; smoothedScope.fill(0);
  if (wasPlaying) {
    try { await audio.play(); updatePlaybackUI(); }
    catch { status.textContent = 'TRACK READY / PRESS PLAY'; }
  } else status.textContent = `TRACK / ${currentTrack.title}`;
});
const changeTrack = (direction) => {
  const currentIndex = trackKeys.indexOf(document.querySelector('#track-select').value);
  const nextIndex = (currentIndex + direction + trackKeys.length) % trackKeys.length;
  const trackSelect = document.querySelector('#track-select');
  trackSelect.value = trackKeys[nextIndex];
  trackSelect.dispatchEvent(new Event('change', { bubbles: true }));
};
const changeVolume = (direction) => {
  audio.volume = Math.min(1, Math.max(0, Math.round((audio.volume + direction * .08) * 100) / 100));
  status.textContent = `VOLUME / ${Math.round(audio.volume * 100)}%`;
};
audio.addEventListener('ended', () => { autoAdvance = true; changeTrack(1); });
audio.addEventListener('loadedmetadata', () => drawPlayerScreen(performance.now()));
const meterLabels = { wscope: 'WINAMP SCOPE', wbars: 'WINAMP BARS', chladni: 'CHLADNI' };
const setMeter = (meter) => {
  meterMode = meter;
  scopeHistory.length = 0;
  barLevels.fill(0); barPeaks.fill(0);
  status.textContent = `METER / ${meterLabels[meterMode]}`;
};
document.querySelector('#meter-select').addEventListener('change', (event) => setMeter(event.target.value));
const cycleMeter = () => {
  const meters = Object.keys(meterLabels);
  const next = meters[(meters.indexOf(meterMode) + 1) % meters.length];
  const select = document.querySelector('#meter-select');
  select.value = next;
  select.dispatchEvent(new Event('change'));
};

const canvas = document.querySelector('#pocket-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
let renderPixelRatio = 2;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, renderPixelRatio));
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const pmremGenerator = new THREE.PMREMGenerator(renderer);
const studioEnvironment = new RoomEnvironment();
scene.environment = pmremGenerator.fromScene(studioEnvironment, .04).texture;
studioEnvironment.dispose();
pmremGenerator.dispose();
const camera = new THREE.PerspectiveCamera(31, 1, 0.1, 100);
camera.position.set(0, 0.45, 15.5);
const pocket = new THREE.Group();
pocket.scale.setScalar(.15);
pocket.rotation.set(-.1, -.52, .04);
scene.add(pocket);
const hemisphereLight = new THREE.HemisphereLight(0xd5fff5, 0x132625, 3.1); scene.add(hemisphereLight);
const keyLight = new THREE.DirectionalLight(0xd9fff6, 6.5); keyLight.position.set(5, 7, 9); keyLight.castShadow = true; scene.add(keyLight);
const rimLight = new THREE.PointLight(0x77ffdb, 75, 35); rimLight.position.set(-5, 4, 5); scene.add(rimLight);
const fillLight = new THREE.PointLight(0x8fa9ff, 24, 32); fillLight.position.set(3, -1, 7); scene.add(fillLight);
const discoLights = [
  new THREE.PointLight(0xff4f9a, 0, 24), new THREE.PointLight(0x6d79ff, 0, 24),
  new THREE.PointLight(0xcaff79, 0, 24), new THREE.PointLight(0xffb45c, 0, 24)
];
discoLights.forEach((light, index) => { light.position.set(Math.cos(index * Math.PI / 2) * 8, 3, Math.sin(index * Math.PI / 2) * 8); scene.add(light); });
const discoTargets = [new THREE.Object3D(), new THREE.Object3D()];
discoTargets.forEach(target => { target.position.set(0, 0, 0); scene.add(target); });
const discoSpots = [
  new THREE.SpotLight(0xb8ccff, 0, 32, Math.PI / 7, .58, 1.35),
  new THREE.SpotLight(0xffcfaa, 0, 32, Math.PI / 7, .58, 1.35)
];
discoSpots.forEach((spot, index) => { spot.target = discoTargets[index]; spot.castShadow = true; spot.shadow.mapSize.set(512, 512); scene.add(spot); });
const discoFog = new THREE.FogExp2(0x05090d, .009);

let pocketModel;
const playerScreen = document.createElement('canvas');
playerScreen.width = 400; playerScreen.height = 360;
const playerContext = playerScreen.getContext('2d');
playerContext.imageSmoothingEnabled = false;
const playerTexture = new THREE.CanvasTexture(playerScreen);
playerTexture.colorSpace = THREE.SRGBColorSpace;
playerTexture.magFilter = THREE.NearestFilter;
playerTexture.minFilter = THREE.NearestFilter;
const screenTime = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
let oceanScreen = false;
const screenPalette = () => {
  const { r, g, b } = oceanScreen ? { r: 111, g: 211, b: 255 } : scopeTint;
  return {
    accent: `rgb(${r}, ${g}, ${b})`,
    soft: `rgba(${r}, ${g}, ${b}, .35)`,
    glow: `rgba(${r}, ${g}, ${b}, .18)`,
    background: oceanScreen ? '#071a2b' : '#050811',
    ink: '#f3faf4',
    muted: '#a6b7b1'
  };
};
function drawAlbumArt(context, x, y, size, palette) {
  const { accent, soft, glow } = palette;
  context.save();
  context.fillStyle = '#081419'; context.fillRect(x, y, size, size);
  context.strokeStyle = soft; context.lineWidth = 1;
  for (let line = 8; line < size; line += 12) { context.beginPath(); context.moveTo(x, y + line); context.lineTo(x + size, y + line); context.stroke(); }
  context.beginPath(); context.rect(x, y, size, size); context.clip();
  if (currentTrack.art === 'orbit') {
    context.strokeStyle = accent; context.lineWidth = 2;
    [18, 34, 50].forEach((radius, index) => { context.beginPath(); context.ellipse(x + size * .52, y + size * .5, radius, radius * .42, -.42, 0, Math.PI * 2); context.stroke(); if (index === 1) { context.fillStyle = accent; context.fillRect(x + size * .69, y + size * .44, 5, 5); } });
  } else if (currentTrack.art === 'sunset') {
    context.fillStyle = glow; context.fillRect(x, y + size * .52, size, size * .48);
    context.fillStyle = accent; context.beginPath(); context.arc(x + size * .5, y + size * .48, size * .22, 0, Math.PI * 2); context.fill();
    context.strokeStyle = '#071419'; context.lineWidth = 2; for (let line = 0; line < 7; line++) { context.beginPath(); context.moveTo(x, y + size * (.4 + line * .075)); context.lineTo(x + size, y + size * (.82 - line * .025)); context.stroke(); }
  } else if (currentTrack.art === 'city') {
    context.fillStyle = glow; context.fillRect(x, y, size, size);
    context.fillStyle = accent; [12, 30, 46, 67, 82].forEach((left, index) => { const tall = [34, 61, 43, 74, 51][index]; context.fillRect(x + left, y + size - tall - 10, 11, tall); });
    context.fillStyle = '#081419'; for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) context.fillRect(x + 15 + col * 17, y + 34 + row * 13, 3, 4);
  } else if (currentTrack.art === 'prism') {
    context.strokeStyle = accent; context.lineWidth = 3; context.beginPath(); context.moveTo(x + size * .5, y + 13); context.lineTo(x + size - 15, y + size - 15); context.lineTo(x + 15, y + size - 15); context.closePath(); context.stroke();
    context.fillStyle = glow; context.beginPath(); context.moveTo(x + size * .5, y + 21); context.lineTo(x + size - 25, y + size - 22); context.lineTo(x + 25, y + size - 22); context.closePath(); context.fill();
  } else {
    context.fillStyle = glow; context.fillRect(x, y, size, size);
    context.fillStyle = accent; for (let row = 0; row < 5; row++) for (let col = 0; col < 5; col++) if ((row + col) % 2 === 0) context.fillRect(x + 9 + col * 20, y + 9 + row * 20, 13, 13);
  }
  context.restore();
  context.strokeStyle = accent; context.lineWidth = 1; context.strokeRect(x + .5, y + .5, size - 1, size - 1);
  context.fillStyle = accent; context.font = '700 8px monospace'; context.fillText('TAU', x + 8, y + size - 8);
}
function drawPlayerMeter(context, time, palette) {
  const { accent, ink } = palette, x = 0, y = 151, width = 400, height = 128;
  const playing = !audio.paused && analyser;
  context.fillStyle = '#000'; context.fillRect(x, y, width, height);
  context.save(); context.beginPath(); context.rect(x, y, width, height); context.clip();
  const level = (index) => playing && frequencyData ? frequencyData[Math.min(frequencyData.length - 1, 5 + index * 11)] / 255 : .18 + .11 * Math.sin(time * .0018 + index * .73);
  if (meterMode === 'wbars') {
    const count = 32, gap = 4, barWidth = (width - 32 - (count - 1) * gap) / count;
    for (let index = 0; index < count; index++) {
      const amount = Math.max(.07, level(index)); const barHeight = amount * 112;
      const left = 16 + index * (barWidth + gap), bottom = y + 122;
      context.fillStyle = '#121c2e'; context.fillRect(left, y + 3, barWidth, 119);
      context.fillStyle = accent; context.fillRect(left, bottom - barHeight, barWidth, barHeight);
      context.fillStyle = ink; context.fillRect(left, bottom - barHeight - 3, barWidth, 2);
    }
  } else if (meterMode === 'chladni') {
    const centreX = width / 2, centreY = y + height / 2, energy = level(3);
    context.strokeStyle = palette.soft; context.lineWidth = 1;
    for (let row = 0; row < 9; row++) { context.beginPath(); context.moveTo(0, y + row * 16); context.lineTo(width, y + row * 16); context.stroke(); }
    context.fillStyle = accent;
    for (let px = 12; px < width; px += 7) for (let py = y + 8; py < y + height; py += 7) {
      const dx = (px - centreX) / width, dy = (py - centreY) / height;
      const field = Math.abs(Math.sin(dx * 29 + time * .0014) * Math.cos(dy * 23 - time * .001) + Math.sin((dx + dy) * 14));
      if (field < .12 + energy * .08) context.fillRect(px, py, 2, 2);
    }
  } else {
    context.strokeStyle = palette.soft; context.lineWidth = 1;
    for (let gx = 0; gx <= width; gx += 32) { context.beginPath(); context.moveTo(gx, y); context.lineTo(gx, y + height); context.stroke(); }
    for (let gy = y; gy <= y + height; gy += 16) { context.beginPath(); context.moveTo(0, gy); context.lineTo(width, gy); context.stroke(); }
    context.beginPath();
    for (let index = 0; index <= 120; index++) {
      const ratio = index / 120, wave = playing && audioData ? (audioData[Math.floor(ratio * (audioData.length - 1))] - 128) / 128 : Math.sin(ratio * Math.PI * 4 + time * .003) * .48 + Math.sin(ratio * Math.PI * 15 - time * .0014) * .12;
      const px = ratio * width, py = y + height / 2 + wave * height * .38;
      index ? context.lineTo(px, py) : context.moveTo(px, py);
    }
    context.strokeStyle = accent; context.lineWidth = 2; context.shadowColor = accent; context.shadowBlur = 8; context.stroke(); context.shadowBlur = 0;
  }
  context.restore();
}
function drawPlayerScreen(time) {
  const context = playerContext, palette = screenPalette(), { accent, ink, muted } = palette, playing = !audio.paused;
  const width = playerScreen.width, height = playerScreen.height;
  context.fillStyle = palette.background; context.fillRect(0, 0, width, height);
  context.strokeStyle = palette.soft; context.globalAlpha = .2; context.lineWidth = 1;
  for (let x = 0; x <= width; x += 32) { context.beginPath(); context.moveTo(x, 0); context.lineTo(x, height); context.stroke(); }
  for (let y = 0; y <= height; y += 40) { context.beginPath(); context.moveTo(0, y); context.lineTo(width, y); context.stroke(); }
  context.globalAlpha = 1;
  drawAlbumArt(context, 8, 8, 128, palette);
  context.fillStyle = 'rgba(50, 69, 23, .95)'; context.beginPath(); context.roundRect(152, 8, 44, 22, 8); context.fill();
  context.fillStyle = accent; context.font = '700 9px monospace'; context.fillText('TAU', 163, 22);
  context.fillStyle = ink; context.font = '700 20px monospace'; context.fillText(currentTrack.title, 152, 62);
  context.fillStyle = accent; context.font = '700 12px monospace'; context.fillText(currentTrack.artist, 152, 84);
  context.fillStyle = muted; context.font = '12px monospace'; context.fillText(currentTrack.collection, 152, 105);
  context.fillStyle = muted; context.font = '9px monospace'; context.fillText(playing ? 'PLAYING' : 'PAUSED', 152, 129);
  drawPlayerMeter(context, time, palette);
  const duration = Number.isFinite(audio.duration) ? audio.duration : 0, elapsed = audio.currentTime, progress = duration ? Math.min(1, elapsed / duration) : 0;
  context.fillStyle = '#121c2e'; context.fillRect(0, 292, width, 8); context.fillStyle = accent; context.fillRect(0, 292, width * progress, 8);
  context.fillStyle = accent; context.font = '700 11px monospace'; context.fillText(screenTime(elapsed), 16, 319);
  context.fillStyle = ink; context.fillText(`${String(trackKeys.indexOf(document.querySelector('#track-select').value) + 1).padStart(2, '0')} / 05`, 178, 319); context.fillText(duration ? screenTime(duration) : '--:--', 344, 319);
  context.fillStyle = '#121c2e'; context.fillRect(0, 332, width, 28);
  context.fillStyle = accent; context.font = '700 10px monospace'; context.fillText(playing ? '▶ PLAYING' : '■ STOPPED', 16, 350);
  context.fillStyle = muted; context.fillText(`X ${meterLabels[meterMode]}   ↑↓ VOL`, 144, 350);
  playerTexture.needsUpdate = true;
}


const pocketSyncColours = {
  black:'#000000',white:'#f5f5f5',glow:'#a3c38a',indigo:'#504c89',red:'#872b2a',green:'#068a64',blue:'#445a99',yellow:'#e3af2d',pink:'#ee8db7',orange:'#ec9f4a',silver:'#d0cdcc',
  trans_purple:'#cdaffa',trans_orange:'#c8820a',trans_clear:'#dcdcdc',trans_smoke:'#787878',trans_red:'#eb5a5a',trans_blue:'#6e64ff',trans_green:'#6eff6e',
  aluminium_natural:'#b4b9b9',aluminium_noir:'#414141',aluminium_black:'#141414',aluminium_indigo:'#46418b',
  gbc_kiwi:'#78970c',gbc_dandelion:'#f5a930',gbc_teal:'#00666d',gbc_grape:'#47327b',gbc_berry:'#7f1f39',gbc_gold:'#a4a383'
};
const controlMetadata = {
  'track-select': { label: 'TRACK', icon: '<svg viewBox="0 0 18 18"><path d="M7 13.5a2.5 2.5 0 1 1-1.5-2.3V5l8-1.5v7a2.5 2.5 0 1 1-1.5-2.3V2.3L5.5 3.5v7.7A2.5 2.5 0 0 1 7 13.5Z"/></svg>' },
  'meter-select': { label: 'METER', icon: '<svg viewBox="0 0 18 18"><path d="M1.5 9h2l1.7-4 3.1 8 2.5-6 1.7 2h4"/></svg>' },
  'pocket-colour': { label: 'COLOUR', icon: '<svg viewBox="0 0 18 18"><circle cx="9" cy="9" r="5.5"/></svg>' },
  'render-select': { label: 'RENDER', icon: '<svg viewBox="0 0 18 18"><path d="m9 2.5 5.5 3.2v6.6L9 15.5l-5.5-3.2V5.7L9 2.5Zm0 0v6.4m5.5-3.2L9 8.9 3.5 5.7"/></svg>' },
  'light-select': { label: 'LIGHT', icon: '<svg viewBox="0 0 18 18"><path d="M9 2.2v2.1M9 13.7v2.1M2.2 9h2.1m9.4 0h2.1M4.2 4.2l1.5 1.5m6.6 6.6 1.5 1.5m0-9.6-1.5 1.5m-6.6 6.6-1.5 1.5"/><circle cx="9" cy="9" r="2.5"/></svg>' }
};
const mountCustomControls = () => {
  const strip = document.querySelector('#control-strip');
  Object.entries(controlMetadata).forEach(([id, metadata]) => {
    const select = document.querySelector(`#${id}`);
    const details = document.createElement('details'); details.className = `control-menu control-${id.replace('-select', '')}`;
    const summary = document.createElement('summary');
    summary.innerHTML = `<span class="control-name">${metadata.icon}<span>${metadata.label}</span></span><span class="control-value"></span><span class="control-chevron" aria-hidden="true">⌄</span>`;
    const panel = document.createElement('div'); panel.className = 'control-options'; panel.setAttribute('role', 'listbox'); panel.setAttribute('aria-label', metadata.label);
    Array.from(select.children).forEach(groupOrOption => {
      const options = groupOrOption.tagName === 'OPTGROUP' ? Array.from(groupOrOption.children) : [groupOrOption];
      if (groupOrOption.tagName === 'OPTGROUP') { const group = document.createElement('span'); group.className = 'control-group'; group.textContent = groupOrOption.label; panel.append(group); }
      options.forEach(option => {
        const choice = document.createElement('button'); choice.type = 'button'; choice.className = 'control-option'; choice.dataset.value = option.value; choice.setAttribute('role', 'option');
        const swatch = id === 'pocket-colour' ? `<i class="colour-swatch" style="--swatch:${pocketSyncColours[option.value]}"></i>` : '';
        choice.innerHTML = `${swatch}<span>${option.textContent}</span><b aria-hidden="true">✓</b>`;
        choice.addEventListener('click', () => { select.value = option.value; select.dispatchEvent(new Event('change', { bubbles: true })); details.open = false; summary.focus(); });
        panel.append(choice);
      });
    });
    const update = () => {
      const selected = select.options[select.selectedIndex];
      summary.querySelector('.control-value').textContent = selected.textContent;
      summary.style.setProperty('--selected-colour', id === 'pocket-colour' ? pocketSyncColours[selected.value] : 'transparent');
      panel.querySelectorAll('.control-option').forEach(option => { const chosen = option.dataset.value === select.value; option.classList.toggle('is-selected', chosen); option.setAttribute('aria-selected', String(chosen)); });
    };
    select.addEventListener('change', update); update();
    details.append(summary, panel); strip.append(details);
  });
};
mountCustomControls();
let renderMode = 'studio';
let lightingMode = 'gallery';
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const applyRenderMode = (quiet = false) => {
  const modes = {
    studio: { pixelRatio: 2, tone: THREE.ACESFilmicToneMapping, exposure: 1.05, shadows: true, shadowType: THREE.PCFSoftShadowMap, shellRoughness: .3, controlRoughness: .28, clearcoat: .3, wireframe: false },
    glass: { pixelRatio: 2, tone: THREE.ACESFilmicToneMapping, exposure: 1.22, shadows: true, shadowType: THREE.PCFSoftShadowMap, shellRoughness: .14, controlRoughness: .16, clearcoat: .8, wireframe: false },
    matte: { pixelRatio: 1.5, tone: THREE.ACESFilmicToneMapping, exposure: .91, shadows: true, shadowType: THREE.PCFSoftShadowMap, shellRoughness: .62, controlRoughness: .55, clearcoat: .04, wireframe: false },
    noir: { pixelRatio: 2, tone: THREE.ReinhardToneMapping, exposure: .72, shadows: true, shadowType: THREE.PCFSoftShadowMap, shellRoughness: .24, controlRoughness: .2, clearcoat: .48, wireframe: false },
    specimen: { pixelRatio: 1.25, tone: THREE.NoToneMapping, exposure: 1, shadows: false, shadowType: THREE.BasicShadowMap, shellRoughness: .45, controlRoughness: .42, clearcoat: 0, wireframe: true }
  };
  const mode = modes[renderMode];
  renderPixelRatio = mode.pixelRatio;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, renderPixelRatio));
  renderer.toneMapping = mode.tone; renderer.toneMappingExposure = mode.exposure;
  renderer.shadowMap.enabled = mode.shadows; renderer.shadowMap.type = mode.shadowType;
  const colour = document.querySelector('#pocket-colour').value;
  const translucent = colour.startsWith('trans_');
  const metallic = colour.startsWith('aluminium_') || colour === 'silver';
  pocketModel?.finishMaterials.forEach(material => {
    const cap = pocketModel.capMaterials.has(material);
    material.color.set(pocketSyncColours[colour]);
    if (cap) material.color.multiplyScalar(translucent ? .65 : .82);
    material.roughness = translucent && renderMode === 'studio' ? .13 : mode.shellRoughness;
    material.clearcoat = mode.clearcoat;
    material.transmission = translucent ? (renderMode === 'glass' ? .98 : cap ? .78 : .88) : 0;
    material.thickness = translucent ? 1.25 : 0;
    material.attenuationColor.set(translucent ? pocketSyncColours[colour] : '#ffffff');
    material.attenuationDistance = 6;
    material.metalness = metallic ? .9 : 0;
    material.emissive.set(colour === 'glow' ? pocketSyncColours[colour] : '#000000');
    material.emissiveIntensity = .2;
    material.wireframe = mode.wireframe;
    material.needsUpdate = true;
  });
  if (!quiet) status.textContent = `RENDER / ${renderMode.replaceAll('_', ' ').toUpperCase()}`;
};
const setLight = (light, color, intensity, position) => { light.color.set(color); light.intensity = intensity; light.position.set(...position); };
const applyLightingMode = (quiet = false) => {
  discoLights.forEach(light => { light.intensity = 0; });
  discoSpots.forEach(spot => { spot.intensity = 0; });
  scene.fog = null;
  if (lightingMode === 'gallery') {
    hemisphereLight.color.set('#d5fff5'); hemisphereLight.groundColor.set('#132625'); hemisphereLight.intensity = 3.1;
    setLight(keyLight, '#d9fff6', 6.5, [5, 7, 9]); setLight(rimLight, '#77ffdb', 75, [-5, 4, 5]); setLight(fillLight, '#8fa9ff', 24, [3, -1, 7]);
  } else if (lightingMode === 'theme') {
    const finish = new THREE.Color(pocketSyncColours[document.querySelector('#pocket-colour').value]);
    const opposite = finish.clone().offsetHSL(.5, 0, .1);
    hemisphereLight.color.copy(finish).lerp(new THREE.Color('#ffffff'), .35); hemisphereLight.groundColor.copy(finish).multiplyScalar(.11); hemisphereLight.intensity = 2.6;
    setLight(keyLight, finish.clone().lerp(new THREE.Color('#ffffff'), .42), 6.8, [5, 7, 9]); setLight(rimLight, opposite, 72, [-5, 4, 5]); setLight(fillLight, finish, 32, [3, -1, 7]);
  } else if (lightingMode === 'sunset') {
    hemisphereLight.color.set('#ffd4a8'); hemisphereLight.groundColor.set('#211019'); hemisphereLight.intensity = 2.5;
    setLight(keyLight, '#ffe1bc', 7.4, [6, 5, 8]); setLight(rimLight, '#ff4f9a', 68, [-6, 2, 3]); setLight(fillLight, '#754bff', 20, [1, -2, 7]);
  } else if (lightingMode === 'midnight') {
    hemisphereLight.color.set('#9db9ff'); hemisphereLight.groundColor.set('#050a18'); hemisphereLight.intensity = 1.35;
    setLight(keyLight, '#b8cbff', 3.8, [3, 8, 7]); setLight(rimLight, '#3e6aff', 95, [-4, 3, 4]); setLight(fillLight, '#281d6e', 32, [4, -1, 6]);
  } else {
    hemisphereLight.color.set('#111827'); hemisphereLight.groundColor.set('#030407'); hemisphereLight.intensity = .8;
    setLight(keyLight, '#e6efff', 2.3, [4, 7, 8]); setLight(rimLight, '#ffffff', 18, [-5, 4, 5]); setLight(fillLight, '#182132', 10, [3, -1, 7]);
    scene.fog = discoFog;
    discoLights.forEach(light => { light.intensity = reducedMotion ? 18 : 6; });
    discoSpots.forEach(spot => { spot.intensity = reducedMotion ? 16 : 4; });
  }
  if (!quiet) status.textContent = `LIGHT / ${lightingMode === 'disco' ? 'DISCO STROBE + FOG' : lightingMode.toUpperCase()}`;
};
const applyPocketColour = (colour, quiet = false) => {
  const tint = new THREE.Color(pocketSyncColours[colour]);
  scopeTint = { r: Math.round(tint.r * 255), g: Math.round(tint.g * 255), b: Math.round(tint.b * 255) };
  document.querySelector('#pocket-colour').value = colour;
  applyRenderMode(true); applyLightingMode(true);
  if (!quiet) status.textContent = `FINISH / ${colour.replaceAll('_',' ').toUpperCase()}`;
};
document.querySelector('#pocket-colour').addEventListener('change', (event) => applyPocketColour(event.target.value));
document.querySelector('#render-select').addEventListener('change', (event) => { renderMode = event.target.value; applyRenderMode(); });
document.querySelector('#light-select').addEventListener('change', (event) => { lightingMode = event.target.value; applyLightingMode(); });
applyRenderMode(true); applyLightingMode(true);
applyPocketColour('trans_green', true);

loadHeroPocket(playerTexture).then(model => {
  pocketModel = model;
  model.scene.scale.setScalar(200);
  pocket.add(model.scene);
  applyRenderMode(true);
  drawPlayerScreen(0);
}).catch(error => {
  console.error('Pocket model failed to load', error);
  status.textContent = 'The Pocket preview could not load. Refresh to try again.';
});

const pocketActions = {
  play: togglePlayback,
  pause: () => { audio.pause(); updatePlaybackUI(); },
  previous: () => changeTrack(-1),
  next: () => changeTrack(1),
  left: () => changeTrack(-1),
  right: () => changeTrack(1),
  up: () => changeVolume(1),
  down: () => changeVolume(-1),
  louder: () => changeVolume(1),
  quieter: () => changeVolume(-1),
  meter: cycleMeter,
  theme: () => {
    oceanScreen = !oceanScreen;
    status.textContent = `SCREEN THEME / ${oceanScreen ? 'OCEAN' : 'TAU'}`;
  },
};
const shortcuts = new Map([
  [' ', ['A', 'play']], ['x', ['X', 'meter']], ['y', ['Y', 'theme']],
  ['ArrowLeft', ['D-pad', 'left']], ['ArrowRight', ['D-pad', 'right']],
  ['ArrowUp', ['D-pad', 'up']], ['ArrowDown', ['D-pad', 'down']],
]);
canvas.addEventListener('keydown', event => {
  const shortcut = shortcuts.get(event.key.length === 1 ? event.key.toLowerCase() : event.key);
  if (!shortcut || event.altKey || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  const [name, action] = shortcut;
  if (event.repeat && name !== 'D-pad') return;
  pocketModel?.press(name, name === 'D-pad' ? action : undefined);
  pocketActions[action]();
});

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let gesture = null;
let targetRotation = -.52;
function pickControl(event) {
  if (!pocketModel) return null;
  const rect = canvas.getBoundingClientRect();
  pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
  raycaster.setFromCamera(pointer, camera);
  return pocketModel.pick(raycaster);
}
canvas.addEventListener('pointerdown', event => {
  if (gesture || event.button !== 0) return;
  const hit = pickControl(event);
  gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, rotation: targetRotation, hit, turning: false };
  if (hit) pocketModel.press(hit.control.name, hit.direction, true);
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', event => {
  if (gesture?.id !== event.pointerId) return;
  const dx = event.clientX - gesture.x;
  if (!gesture.turning && Math.hypot(dx, event.clientY - gesture.y) <= 7) return;
  gesture.turning = true;
  if (gesture.hit) gesture.hit.control.held = false;
  targetRotation = gesture.rotation + dx * .012;
});
function finishGesture(event) {
  if (gesture?.id !== event.pointerId) return;
  const { hit, turning, x, y } = gesture;
  gesture = null;
  if (!hit) return;
  hit.control.held = false;
  const rect = canvas.getBoundingClientRect();
  const inside = event.clientX >= rect.left && event.clientX <= rect.right &&
    event.clientY >= rect.top && event.clientY <= rect.bottom;
  if (event.type === 'pointerup' && inside && !turning && Math.hypot(event.clientX - x, event.clientY - y) <= 7) {
    pocketActions[hit.action]();
  }
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, finishGesture);
function resize() {
  const { width, height } = canvas.getBoundingClientRect();
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.position.y = window.matchMedia('(max-width: 800px)').matches ? -1.05 : .45;
  camera.updateProjectionMatrix();
  const dpr = Math.min(window.devicePixelRatio, 2);
  scopeCanvas.width = Math.round(width * dpr);
  scopeCanvas.height = Math.round(height * dpr);
  scopeContext.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize',resize); resize();
function drawMirroredBars(time, width, height, playing, energy, r, g, b) {
  const baseline = height * .79;
  const top = height * .24;
  const usableHeight = baseline - top;
  const centreX = width * .5;
  const step = Math.min(width / 26, 31);
  const barWidth = Math.max(3, step * .54);
  scopeContext.strokeStyle = `rgba(${r}, ${g}, ${b}, .065)`;
  scopeContext.lineWidth = 1;
  for (let x = centreX % step; x <= width; x += step * 2) { scopeContext.beginPath(); scopeContext.moveTo(x, top); scopeContext.lineTo(x, baseline); scopeContext.stroke(); }
  for (let y = top; y <= baseline; y += usableHeight / 6) { scopeContext.beginPath(); scopeContext.moveTo(0, y); scopeContext.lineTo(width, y); scopeContext.stroke(); }
  const bandCount = barLevels.length;
  for (let index = 0; index < bandCount; index++) {
    let target;
    if (playing) {
      const start = Math.floor(Math.pow(index / bandCount, 1.9) * (frequencyData.length - 1));
      const end = Math.max(start + 1, Math.floor(Math.pow((index + 1) / bandCount, 1.9) * (frequencyData.length - 1)));
      let total = 0;
      for (let bin = start; bin <= end; bin++) total += frequencyData[bin] / 255;
      target = total / (end - start + 1);
    } else target = .08 + (Math.sin(time * .0011 + index * .61) + Math.sin(time * .00047 + index * 1.77) + 2) * .055;
    const rise = .34, fall = .055;
    barLevels[index] += (target - barLevels[index]) * (target > barLevels[index] ? rise : fall);
    barPeaks[index] = Math.max(barLevels[index], barPeaks[index] - .009);
    const barHeight = Math.max(3, barLevels[index] * usableHeight * (playing ? 1.28 : .9));
    const peakY = baseline - Math.min(usableHeight, barPeaks[index] * usableHeight * (playing ? 1.28 : .9));
    const leftX = centreX - (index + 1) * step + (step - barWidth) / 2;
    const rightX = centreX + index * step + (step - barWidth) / 2;
    const alpha = playing ? .13 + Math.min(.17, energy * .16) : .1;
    const fill = `rgba(${r}, ${g}, ${b}, ${alpha})`;
    scopeContext.fillStyle = fill;
    scopeContext.fillRect(leftX, baseline - barHeight, barWidth, barHeight);
    scopeContext.fillRect(rightX, baseline - barHeight, barWidth, barHeight);
    scopeContext.fillStyle = `rgba(${r}, ${g}, ${b}, ${playing ? .42 : .2})`;
    scopeContext.fillRect(leftX, peakY, barWidth, 1.5);
    scopeContext.fillRect(rightX, peakY, barWidth, 1.5);
  }
}
function drawScope(time) {
  const width = scopeCanvas.clientWidth, height = scopeCanvas.clientHeight;
  if (!width || !height) return;
  scopeContext.clearRect(0, 0, width, height);
  const playing = !audio.paused && analyser;
  let energy = .18;
  if (playing) {
    analyser.getByteTimeDomainData(audioData); analyser.getByteFrequencyData(frequencyData);
    for (let i=0; i<18; i++) energy += frequencyData[i] / 255;
    energy /= 19;
    for (let i=0; i<scopeSamples; i++) {
      const sourceIndex = Math.floor(i / (scopeSamples - 1) * (audioData.length - 1));
      const target = (audioData[sourceIndex] - 128) / 128;
      smoothedScope[i] += (target - smoothedScope[i]) * .13;
    }
    scopeHistory.unshift(Array.from(smoothedScope));
    if (scopeHistory.length > 5) scopeHistory.pop();
  }
  const centreY = height * .52, amplitude = playing ? height * (.17 + energy * .18) : height * .19;
  const hueShift = playing ? Math.min(1, energy * 1.7) : .32 + Math.sin(time * .00024) * .14;
  const r = Math.round(scopeTint.r + (205 - scopeTint.r) * hueShift), g = Math.round(scopeTint.g + (255 - scopeTint.g) * hueShift), b = Math.round(scopeTint.b + (118 - scopeTint.b) * hueShift);
  if (meterMode === 'wbars') {
    drawMirroredBars(time, width, height, playing, energy, r, g, b);
    return;
  }
  scopeContext.strokeStyle = `rgba(${r}, ${g}, ${b}, .09)`; scopeContext.lineWidth = 1;
  for (let x = 0; x <= width; x += width / 12) { scopeContext.beginPath(); scopeContext.moveTo(x, height * .18); scopeContext.lineTo(x, height * .84); scopeContext.stroke(); }
  for (let y = height * .2; y <= height * .8; y += height / 10) { scopeContext.beginPath(); scopeContext.moveTo(0, y); scopeContext.lineTo(width, y); scopeContext.stroke(); }
  const drawTrace = (samples, alpha, scale = 1) => {
    scopeContext.beginPath();
    for (let i=0; i<scopeSamples; i++) {
      const progress = i / (scopeSamples - 1), x = progress * width;
      const idle = Math.sin(progress * Math.PI * (2.4 + Math.sin(time * .00015)) + time * .00078) * .63 + Math.sin(progress * Math.PI * 8 + time * .00039) * .18;
      const sample = playing ? samples[i] * 2.35 : idle;
      const y = centreY + sample * amplitude * scale;
      i ? scopeContext.lineTo(x, y) : scopeContext.moveTo(x, y);
    }
    scopeContext.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`; scopeContext.stroke();
  };
  scopeContext.lineWidth = 1.1;
  if (playing) scopeHistory.slice().reverse().forEach((trace, index) => drawTrace(trace, .045 + index * .035, 1 + index * .025));
  else { drawTrace(smoothedScope, .16, .68); drawTrace(smoothedScope, .1, -.44); }
  scopeContext.lineWidth = playing ? 2.1 : 1.45;
  scopeContext.shadowColor = `rgba(${r}, ${g}, ${b}, .9)`;
  scopeContext.shadowBlur = playing ? 19 + energy * 26 : 12;
  drawTrace(smoothedScope, playing ? .8 : .48);
  scopeContext.shadowBlur = 0;
}
let previousFrameTime = 0;
function animate(time){
  const frameDelta = Math.min((time - previousFrameTime) / 1000, .1); previousFrameTime = time;
  if (lightingMode === 'disco' && !reducedMotion) {
    const orbit = time * .00072;
    const strobe = Math.pow(Math.max(0, Math.sin(time * .014)), 12);
    const crossLight = .18 + strobe * .82;
    discoLights.forEach((light, index) => {
      const phase = orbit + index * Math.PI / 2;
      light.position.set(Math.cos(phase) * 9, 2.8 + Math.sin(phase * 1.9) * 3.6, Math.sin(phase) * 8 + 5);
      light.intensity = 5 + crossLight * (index % 2 ? 68 : 54);
    });
    discoTargets[0].position.set(Math.sin(orbit * 1.8) * 2.1, -.35, 0);
    discoTargets[1].position.set(-Math.cos(orbit * 1.5) * 2.1, .4, 0);
    discoSpots[0].position.set(-9 + Math.sin(orbit) * 2, 10, 8);
    discoSpots[1].position.set(9 + Math.cos(orbit * 1.15) * 2, 8, 7);
    discoSpots[0].intensity = 4 + crossLight * 42;
    discoSpots[1].intensity = 4 + crossLight * 36;
  }
  pocket.rotation.y += (targetRotation - pocket.rotation.y) * (reducedMotion ? 1 : .065);
  pocket.rotation.x = -.1 + (reducedMotion ? 0 : Math.sin(time * .00045) * .015);
  pocket.position.y = reducedMotion ? 0 : Math.sin(time * .001) * .3;
  pocketModel?.update(frameDelta);
  drawScope(time); drawPlayerScreen(time); renderer.render(scene,camera); requestAnimationFrame(animate);
} requestAnimationFrame(animate);
