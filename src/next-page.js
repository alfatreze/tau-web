import { h, $ } from './site/dom.js';
import { player, Live, pad, calm, closeUp, speak } from './player/live.js';
import { LANGUAGES } from './player/sample.js';
import { visit } from './player/views.js';

// What is new: [title, text, [button, screen]...]
const NEW = [
  ['home', 'A new home', 'What is playing, your own lists and the whole library, on one screen.', ['Open it', 'home']],
  ['favorites', 'Favorites', 'Select + A puts a star on the song you hear. They are all in one list.', ['Favorites', 'favorites'], ['Most played', 'most']],
  ['playlists', 'Playlists on the Pocket', 'Make, name, sort and delete them with the buttons. X on any song adds it to one.', ['Playlists', 'playlists'], ['The keyboard', 'keyboard'], ['A song’s menu', 'songmenu']],
  ['queue', 'Up next', 'Line up songs without losing the album you are in. L or R in the library shows the queue.', ['The queue', 'queue']],
  ['lyrics', 'Lyrics', 'An eighth meter shows the words, line by line when the file has times. Put an .lrc or .txt file beside the song.', ['With the cover', 'lyrics'], ['Full screen', 'lyricsfull']],
  ['themes', 'Twenty themes', 'Matched to Pocket and Game Boy Color finishes, each with its own accents. Make up to eight more on the Pocket.', ['The themes', 'themes'], ['My Themes', 'mythemes']],
  ['meters', 'Pick a meter by its picture', 'The meters and themes are pictures now. Y brings back the list.', ['The meters', 'meters']],
  ['sound', 'Crossfeed', 'Headphones sound a little more like speakers: light, medium or strong.', ['Audio settings', 'audio']],
  ['languages', 'Twelve more languages', 'Choose one below the player and the menus follow.', ['The menu', 'menu']],
];
const live = new Live($('#screen')), motion = $('#motion'), language = $('#language'), status = $('#screen-status'); let s;
pad(live, $('#pad')); closeUp($('#close'), $('.pocket')); const label = () => { motion.textContent = live.wanted ? 'Pause' : 'Play'; }; label();
motion.addEventListener('click', () => { live.play(!live.wanted); label(); }); calm.addEventListener('change', () => { live.play(!calm.matches); label(); });
language.append(...LANGUAGES.map(([, name, code], i) => h('option', { value: String(i), lang: code }, name)));
const press = on => { for (const b of $('#tour').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b === on)); };
const go = (id, b) => { if (!s) return; press(b); visit(s, id); live.draw(); live.wake(); if (matchMedia('(max-width: 860px)').matches) $('.player').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' }); };
$('#tour').append(...NEW.map(([id, title, text, ...to]) => h('article', { id }, h('h2', {}, title), h('p', {}, text), h('div', { class: 'row' }, to.map(([t, where]) => { const b = h('button', { type: 'button', class: 'tool', disabled: true, 'aria-pressed': 'false', onclick: () => go(where, b) }, t); return b; })))));
language.addEventListener('change', async () => { if (!s) return; const v = Number(language.value); try { await speak(s, v); if (Number(language.value) === v) go('menu', [...$('#tour').querySelectorAll('#languages button')][0]); status.textContent = ''; } catch (e) { language.value = '0'; status.textContent = e.message; } });
player([], 'next/').then(p => { s = p; s.run(1200); for (const b of $('#tour').querySelectorAll('button')) b.disabled = false; const first = $(`#tour ${/^#[a-z]+$/.test(location.hash) ? location.hash : '#home'} button`) ?? $('#tour button'); live.set(s); press(first); visit(s, NEW.find(n => n[0] === first.closest('article').id)[3][1]); live.draw(); status.textContent = ''; }).catch(() => { status.textContent = 'The preview could not be loaded. Please reload the page.'; });
