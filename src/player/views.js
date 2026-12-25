// The screens the previews show, and how to get to each one with the player's own keys.
import { VIEW, KEY } from './screens.mjs';
const settings = (...keys) => s => { s.view(VIEW.settings); s.run(260); for (const k of keys) s.press(KEY[k]); }, at = (v, ...keys) => s => { s.view(VIEW[v]); s.run(260); for (const k of keys) s.press(KEY[k]); };
// The library remembers how deep it was: go back out of it first, then in again at the top.
const library = (...keys) => s => { s.view(VIEW.library); s.run(260); for (let i = 0; i < 6 && s.state.view === VIEW.library; i++) s.press(KEY.b); s.view(VIEW.library); s.run(260); s.press(KEY.left); for (const k of keys) s.press(KEY[k]); };
export const SCREENS = [
  { id: 'nowplaying', name: 'Now Playing', go: at('nowplaying') }, { id: 'library', name: 'Library', go: library() }, { id: 'tracks', name: 'Tracks', go: library('down', 'down', 'a') }, { id: 'menu', name: 'Menu', go: settings() },
  { id: 'appearance', name: 'Appearance', go: settings('a') }, { id: 'meters', name: 'Meters', go: settings('down', 'a') }, { id: 'equalizer', name: 'Halcyon EQ', go: at('equalizer') }, { id: 'fullscreen', name: 'Full-screen meter', go: at('fullscreen') },
  { id: 'configure', name: 'Configure', go: at('configure') }, { id: 'controls', name: 'Controls', go: at('controls') }, { id: 'help', name: 'Help', go: at('help') }, { id: 'about', name: 'About', go: at('about') }];
/* The coming version (public/player/next): another library, and its own theme pages. */
// Its menu also opens where it was left after My Themes: close it page by page, then open it again.
const menu = (...keys) => s => { s.view(VIEW.settings); s.run(260); for (let i = 0; i < 6 && s.state.view !== VIEW.nowplaying; i++) s.press(KEY.b); settings(...keys)(s); };
const vu = s => { const was = s.state.meter; for (let i = 0; i < s.state.meters; i++) if (s.meterName(i) === 'VU MASTER') s.meter(i); s.view(VIEW.nowplaying); s.run(1200); s.before = was; };
export const NEXT = [
  { id: 'nowplaying', name: 'Now Playing', go: at('nowplaying') }, { id: 'vu', name: 'VU Master', go: vu }, { id: 'library', name: 'Library', go: library('up', 'up', 'up', 'up', 'up', 'up', 'up', 'up', 'up') }, { id: 'album', name: 'Album', go: library('down', 'down', 'down', 'down', 'down', 'down', 'a', 'a') }, { id: 'menu', name: 'Menu', go: menu() },
  { id: 'appearance', name: 'Appearance', go: menu('a') }, { id: 'mythemes', name: 'My Themes', go: menu('a', 'down', 'down', 'a') }, { id: 'meters', name: 'Meters', go: menu('down', 'a') }, { id: 'equalizer', name: 'Halcyon EQ', go: at('equalizer') },
  { id: 'fullscreen', name: 'Full-screen meter', go: at('fullscreen') }, { id: 'configure', name: 'Configure', go: at('configure') }, { id: 'controls', name: 'Controls', go: at('controls') }];
/* The tour of the coming version: what is new, and the player's own keys that open it. */
const home = (...keys) => library(...Array(9).fill('up'), ...keys), down = n => Array(n).fill('down'), row = (s, name) => { for (let i = 0; i < s.state.meters; i++) if (s.meterName(i) === name) return i; return 0; };
const words = v => s => { const was = s.state.meter; s.meter(row(s, 'LYRICS')); s.x.scr_play(3, 7000); s.view(VIEW[v]); s.run(900); s.before = was; };
export const TOUR = {
  home: home(), favorites: home('down', 'a'), playlists: home('down', 'down', 'a'), keyboard: home('down', 'down', 'a', 'down', 'down', 'a'), most: home(...down(4), 'a'),
  queue: s => { home(...down(7), 'a')(s); for (const n of [1, 3, 2]) { for (let i = 0; i < n; i++) s.press(KEY.down); for (const k of ['x', 'down', 'a']) s.press(KEY[k]); } s.press(KEY.r1); }, songmenu: home(...down(7), 'a', 'down', 'x'),
  lyrics: words('nowplaying'), lyricsfull: words('fullscreen'), themes: menu('a', 'a'), mythemes: menu('a', 'down', 'down', 'a'), meters: menu('down', 'a'), audio: menu('down', 'down', 'a', 'down', 'down', 'down', 'right', 'right'), menu: menu() };
export function visit(s, id) { if (s.before != null) { s.meter(s.before); s.before = null; } s.view(VIEW.nowplaying); s.run(260); TOUR[id](s); s.run(300); }
export function show(s, id, list = SCREENS) { if (s.before != null) { s.meter(s.before); s.before = null; } s.view(VIEW.nowplaying); s.run(260); list.find(x => x.id === id).go(s); s.run(300); }
