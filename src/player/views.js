// The screens the previews show, and how to get to each one with the player's own keys.
import { VIEW, KEY } from './screens.mjs';
const settings = (...keys) => s => { s.view(VIEW.settings); s.run(260); for (const k of keys) s.press(KEY[k]); }, at = (v, ...keys) => s => { s.view(VIEW[v]); s.run(260); for (const k of keys) s.press(KEY[k]); };
// The library remembers how deep it was: go back out of it first, then in again at the top.
const library = (...keys) => s => { s.view(VIEW.library); s.run(260); for (let i = 0; i < 6 && s.state.view === VIEW.library; i++) s.press(KEY.b); s.view(VIEW.library); s.run(260); s.press(KEY.left); for (const k of keys) s.press(KEY[k]); };
export const SCREENS = [
  { id: 'nowplaying', name: 'Now Playing', go: at('nowplaying') }, { id: 'library', name: 'Library', go: library() }, { id: 'tracks', name: 'Tracks', go: library('down', 'down', 'a') }, { id: 'menu', name: 'Menu', go: settings() },
  { id: 'appearance', name: 'Appearance', go: settings('a') }, { id: 'meters', name: 'Meters', go: settings('down', 'a') }, { id: 'equalizer', name: 'Halcyon EQ', go: at('equalizer') }, { id: 'fullscreen', name: 'Full-screen meter', go: at('fullscreen') },
  { id: 'configure', name: 'Configure', go: at('configure') }, { id: 'controls', name: 'Controls', go: at('controls') }, { id: 'help', name: 'Help', go: at('help') }, { id: 'about', name: 'About', go: at('about') }];
export function show(s, id) { s.view(VIEW.nowplaying); s.run(260); SCREENS.find(x => x.id === id).go(s); s.run(300); }
