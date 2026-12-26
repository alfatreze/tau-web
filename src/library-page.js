// The library page: choose the card, add songs, see what would change, write. The work itself is in src/library/, in a worker.
import { h, $ } from './site/dom.js';
import { supported, choose, reopen, explain, CardError } from './card/card.js';
import { practice, practiceCard, installCore } from './site/installer.js';

const desk = $('#desk'), AUDIO = /\.(mp3|flac|wav|wave|aiff?|aifc|m4a|m4b|mp4|aac|ogg|oga)$/i, count = (n, one, many = one + 's') => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
const size = n => n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} KB` : n < 1e9 ? `${Math.round(n / 1e6)} MB` : `${(n / 1e9).toFixed(1)} GB`, leaf = p => p.split('/').pop(), plain = p => p.replace(/^\/(card\/Assets\/tau\/common|in)\//, '').replace(/^Assets\/tau\/common\//, '');
const button = (text, onclick, cls = 'button button-primary') => h('button', { type: 'button', class: cls, onclick }, text), show = (...kids) => desk.replaceChildren(...kids.flat().filter(Boolean));
const more = (title, items, open) => items.length ? h('details', { open }, h('summary', {}, title), h('ul', { class: 'long-list' }, items.slice(0, 500).map(i => h('li', {}, i)), items.length > 500 ? h('li', {}, `and ${items.length - 500} more`) : null)) : null;
let card = null, tau = null, shelf = null, songs = [], even = false, worker = null, writing = false;
addEventListener('beforeunload', e => { if (writing) e.preventDefault(); });

/* one question to the worker; stop() ends it */
function ask(what, told = () => {}) {
  worker ??= new Worker(new URL('./library/worker.js', import.meta.url), { type: 'module' });
  return new Promise((ok, no) => { worker.onmessage = ({ data }) => { if (data.progress) told(data.progress); else if (data.failed) no(new CardError(data.failed)); else ok(data.done); }; worker.onerror = () => { stop(); no(new Error('The library engine could not be started. Please reload the page.')); }; worker.postMessage({ practice, engine: new URL('./engine/library.wasm', document.baseURI).href, card: card.root, ...what }); });
}
const stop = () => { worker?.terminate(); worker = null; };
const failed = (e, then) => { const m = explain(e); then(m ? h('div', {}, h('p', { class: 'notice bad', role: 'alert' }, m), e.needs === 'tau' ? h('div', { class: 'row' }, button('Install TAU', installCore)) : null) : null); };

function start(note) {
  const go = pick => async () => { try { show(h('p', { role: 'status' }, 'Reading the card…')); card = await pick(); if (!card) return start(); await open(); } catch (e) { card = null; failed(e, start); } };
  if (practice) return show(note, h('div', { class: 'panel single' }, h('h2', {}, 'Practice mode'), h('p', {}, 'This uses a pretend card inside your browser. No real card is touched.'), h('div', { class: 'row' }, button('Open the practice card', go(() => practiceCard())))));
  if (!supported()) return show(note, h('div', { class: 'panel single' }, h('h2', {}, 'This browser cannot open an SD card'), h('p', {}, 'Use Chrome, Edge or another Chromium browser on a computer. Or use ', h('a', { href: './#releases' }, 'Tau Omega'), ', the desktop app, which does the same and more.')));
  show(note, h('div', { class: 'panel single' }, h('h2', {}, 'Choose your card'), h('ol', { class: 'steps' }, h('li', {}, 'Put your Pocket’s SD card in this computer.'), h('li', {}, 'Choose the card itself: the folder with ', h('code', {}, 'Cores'), ' and ', h('code', {}, 'Assets'), ' in it.'), h('li', {}, 'Allow this site to edit it when the browser asks.')),
    h('div', { class: 'row' }, button('Choose the SD card', go(choose)), button('Use the last card', go(() => reopen(true)), 'button button-outline')), h('p', { class: 'small' }, 'No card at hand? ', h('a', { href: './library.html?practice' }, 'Try it on a pretend one.'))));
}
async function open(note) {
  tau = await card.tau(); if (!tau) throw new CardError('TAU is not on this card yet. Install it, then choose the card again.', 'tau');
  const line = h('p', { role: 'status' }, 'Reading the card…'); show(line); shelf = await ask({ do: 'look' }, p => { if (p.step === 'reading') line.textContent = `Reading the card… ${count(p.done, 'file')}`; }); home(note);
}
/* folders and files, chosen or dropped, as [{ path, file }] */
const picked = list => [...list].map(file => ({ path: file.webkitRelativePath || file.name, file }));
async function dropped(items) {
  const out = [], walk = async (e, at) => { if (e.isFile) out.push({ path: at + e.name, file: await new Promise((ok, no) => e.file(ok, no)) }); else { const r = e.createReader(); for (;;) { const part = await new Promise((ok, no) => r.readEntries(ok, no)); if (!part.length) break; for (const x of part) await walk(x, at + e.name + '/'); } } };
  for (const e of [...items].map(i => i.webkitGetAsEntry?.()).filter(Boolean)) await walk(e, ''); return out;
}
function home(note) {
  const st = shelf.state, list = h('ul', { class: 'shelf', tabindex: '0', 'aria-label': 'Albums on the card' }), fill = q => { const f = shelf.albums.filter(a => `${a.title} ${a.artist}`.toLowerCase().includes(q)); list.replaceChildren(...f.map(a => h('li', {}, h('strong', {}, a.title || 'Untitled'), h('span', {}, count(a.tracks, 'track')), h('small', {}, a.artist))), ...(f.length ? [] : [h('li', {}, h('small', {}, 'Nothing found'))])); };
  fill(''); const chosen = h('div', { 'aria-live': 'polite' }), next = button('', () => check()), zone = h('div', { class: 'drop' });
  const add = found => { const have = new Set(songs.map(s => s.path)); songs.push(...found.filter(s => !have.has(s.path))); tell(); };
  const tell = () => { const music = songs.filter(s => AUDIO.test(s.path)); next.textContent = music.length ? 'See what will change' : 'Check the library'; chosen.replaceChildren(...(songs.length ? [h('p', {}, h('strong', {}, music.length ? count(music.length, 'song') : 'No songs in there'), music.length ? `, ${size(music.reduce((n, s) => n + s.file.size, 0))}. ` : '. ', button('Clear', () => { songs = []; tell(); }, 'text-link'))] : [])); };
  const input = (text, props) => { const i = h('input', { type: 'file', class: 'sr', multiple: true, onchange: () => { add(picked(i.files)); i.value = ''; }, ...props }); return h('label', { class: 'tool' }, text, i); };
  zone.append(h('p', {}, h('strong', {}, 'Drop folders or songs here')), h('div', { class: 'row' }, input('Choose a folder', { webkitdirectory: true }), input('Choose songs', {})), h('p', { class: 'small' }, 'An album folder keeps its name. From a folder of albums, only the albums are copied, without the outer folder.'));
  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('is-over'); }); zone.addEventListener('dragleave', e => { if (!zone.contains(e.relatedTarget)) zone.classList.remove('is-over'); });
  zone.addEventListener('drop', async e => { e.preventDefault(); zone.classList.remove('is-over'); try { add(await dropped(e.dataTransfer.items)); } catch { chosen.replaceChildren(h('p', { class: 'notice bad' }, 'That could not be read. Try the buttons instead.')); } });
  const health = !st.present ? 'There is no library on this card yet.' : !st.valid || !st.root_matches ? 'The library on this card needs to be built again. The check does it.' : st.missing_files ? `${count(st.missing_files, 'song')} in the library ${st.missing_files === 1 ? 'is' : 'are'} no longer on the card. The check puts that right.` : '';
  show(note, h('div', { class: 'desk' },
    h('div', { class: 'panel' }, h('div', {}, h('h2', {}, 'On the card'), h('p', {}, h('strong', {}, card.name), ` · TAU ${tau.version} · `, button('Choose another', () => { stop(); card = null; songs = []; start(); }, 'text-link'))),
      st.valid ? h('ul', { class: 'counts' }, h('li', {}, h('strong', {}, (st.tracks ?? 0).toLocaleString('en')), 'tracks'), h('li', {}, h('strong', {}, shelf.albums.length.toLocaleString('en')), 'albums'), h('li', {}, h('strong', {}, new Set(shelf.albums.map(a => a.artist)).size.toLocaleString('en')), 'artists')) : null,
      health ? h('p', { class: 'notice' }, health) : null, shelf.albums.length > 8 ? h('label', {}, 'Find an album or artist', h('input', { type: 'search', oninput: e => fill(e.target.value.trim().toLowerCase()) })) : null, shelf.albums.length ? list : null),
    h('div', { class: 'panel' }, h('h2', {}, 'Add music'), zone, chosen, h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: even, onchange: e => { even = e.target.checked; } }), h('span', {}, 'Even out the volume of new songs. ', h('small', {}, 'Adds ReplayGain tags to the copies that have none. This listens to every new song, so it takes longer.'))),
      h('div', { class: 'row' }, next), h('p', { class: 'small' }, 'Already copied songs to the card by hand? Check the library without adding anything.'))));
  tell();
}
const STEPS = { reading: 'Reading the card', scanning: 'Reading the songs', hashing: 'Looking at the new songs', copying: 'Preparing the songs', analysing: 'Measuring the volume', converting: 'Converting', silence: 'Listening for silence', building_index: 'Building the library', library: 'Building the library', covers: 'Making the covers', verifying: 'Checking' };
async function check() {
  const what = h('p', { role: 'status' }, 'Reading the card…'), bar = h('progress', { max: 1 }), file = h('p', { class: 'small' }); let said = '';
  show(h('div', { class: 'panel single' }, h('h2', {}, 'Working it out'), what, bar, file, h('p', { class: 'small' }, 'Nothing is written yet. This runs on your computer, so you can keep using other tabs.'), h('div', { class: 'row' }, button('Stop', () => { stop(); home(); }, 'button button-outline'))));
  try {
    review(await ask({ do: 'plan', songs, even }, p => { const t = STEPS[String(p.step).toLowerCase()] ?? 'Working'; if (t !== said) what.textContent = (said = t) + '…'; if (p.total) { bar.max = p.total; bar.value = p.done; } else bar.removeAttribute('value'); file.textContent = p.path ? leaf(p.path) : p.step === 'reading' ? count(p.done, 'file') : ''; }));
  } catch (e) { failed(e, home); }
}
const why = s => /LAME/.test(s) ? 'AAC and Ogg cannot be converted here. Tau Omega can.' : s;
function review({ report: r, write, remove, bytes }) {
  if (r.refused) return home(h('p', { class: 'notice bad', role: 'alert' }, r.refused));
  const music = write.filter(w => AUDIO.test(w.path)), fresh = music.filter(w => w.isNew && !w.from), changed = music.filter(w => !w.isNew), covers = write.filter(w => /\/tau-art\/cover_/.test(w.path)), lyrics = write.some(w => w.path.endsWith('tau-lyrics.bin')), user = write.some(w => w.path.endsWith('tau-user.bin'));
  const left = [...r.skipped.map(s => `${plain(s.file)}: ${why(s.why)}`), ...(r.findings ?? []).filter(f => f.skipped).map(f => `${f.rel}: ${f.message}`)], nothing = !write.length && !remove.length, steps = [
    fresh.length && `Add ${count(fresh.length, 'song')}${r.converted ? `, ${r.converted} of them converted to FLAC` : ''}`, changed.length && `Replace ${count(changed.length, 'song')} that ${changed.length === 1 ? 'is' : 'are'} different on the card`, r.renamed && `Give ${count(r.renamed, 'file or folder', 'files and folders')} a name the Pocket can open`, covers.length && `Make ${count(covers.length, 'cover')}`,
    r.playlists_rewritten && `Correct ${count(r.playlists_rewritten, 'playlist')} to the new names`, lyrics && 'Write the lyrics', user && 'Keep favorites, play counts and playlists with their songs', write.some(w => w.path.endsWith('.tdb')) && `Update the library: ${count(r.library.state.tracks ?? 0, 'track')} in ${count(r.library.albums.length, 'album')}`].filter(Boolean);
  if (!steps.length && !nothing) steps.push('Tidy up a few small files');
  show(h('div', { class: 'panel single' }, h('h2', {}, nothing ? 'All up to date' : 'What will change'), nothing ? h('p', {}, 'The library matches the music on the card. There is nothing to write.') : h('ul', { class: 'changes' }, steps.map(s => h('li', {}, s))),
    r.same && fresh.length + r.same > 0 ? h('p', { class: 'small' }, `${count(r.same, 'file')} you chose ${r.same === 1 ? 'was' : 'were'} already on the card.`) : null, left.length ? h('div', { class: 'notice' }, more(`${count(left.length, 'file')} left out`, left, left.length < 6)) : null, r.notes?.length ? h('div', { class: 'notice' }, r.notes.map(n => h('p', {}, n))) : null,
    more('New songs', fresh.map(w => plain(w.path))), more('New names', (r.renames ?? []).map(n => `${n.from} → ${leaf(n.to)}`)), more('Converted songs', (r.conversions ?? []).map(c => `${plain(c.file)}: ${c.why}`)), nothing ? null : more('Every file that will be written or removed', [...write.map(w => w.path), ...remove.map(p => `${p} (removed)`)]),
    nothing ? null : h('p', { class: 'small' }, `${size(bytes)} will be written. Your browser cannot see how much room the card has; if it runs full, the new files are taken off again.`),
    h('div', { class: 'row' }, nothing ? button('Back to the library', () => { songs = []; home(); }) : button('Write to the card', () => put(r)), nothing ? null : button('Back', () => home(), 'button button-outline'))));
}
async function put(r) {
  writing = true; const bar = h('progress', { max: 1, value: 0 }), file = h('p', { class: 'small' }); show(h('div', { class: 'panel single' }, h('h2', {}, 'Writing'), h('p', { role: 'status' }, 'Leave the card in and this page open.'), bar, file));
  try {
    const { left } = await ask({ do: 'write' }, p => { bar.max = p.total || 1; bar.value = p.done; file.textContent = `${leaf(p.path)} · ${size(p.done)} of ${size(p.total)}`; }); songs = []; shelf = r.library;
    show(h('div', { class: 'panel single' }, h('h2', {}, 'Done.'), h('p', { class: 'notice good', role: 'status' }, 'Everything was written, read back and compared.'), left.length ? h('p', { class: 'notice' }, `${count(left.length, 'old file')} could not be removed. Check the library again to finish.`) : null, h('ol', { class: 'steps' }, h('li', {}, 'Eject the card in your system before you take it out.'), h('li', {}, 'Put it in the Pocket and start TAU.')), h('div', { class: 'row' }, button('Back to the library', () => home()))));
  } catch (e) { failed(e, home); } finally { writing = false; }
}
start();
