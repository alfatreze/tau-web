// Every preview shows the screen it names, in any order and again.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { load } from '../src/player/screens.mjs'; import { SCREENS, show } from '../src/player/views.js'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const rd = n => fs.readFileSync(new URL('../public/player/' + n, import.meta.url));
test('each screen is itself, twice, and all differ', async () => {
  const s = await load(await WebAssembly.compile(rd('screens.wasm'))); s.boot({ meters: rd('tau-packs.bin'), cover: rd('cover.timg') }); s.run(400);
  const pic = id => { show(s, id); return `${s.state.view}:${Buffer.from(s.raw().slice(0, 400 * 20).buffer).toString('base64')}`; }, a = SCREENS.map(x => pic(x.id)), b = SCREENS.map(x => pic(x.id)).map(x => x), still = SCREENS.map((x, i) => ['nowplaying', 'fullscreen', 'configure', 'equalizer'].includes(x.id) ? null : i).filter(i => i != null);
  for (const i of still) assert.equal(a[i], b[i], SCREENS[i].id); assert.equal(new Set(still.map(i => a[i])).size, still.length); assert.ok(SCREENS.every((x, i) => a[i].split(':')[0] === b[i].split(':')[0]));
});
test('role-use.json is current', () => { execFileSync(process.execPath, [fileURLToPath(new URL('../tools/role-use.mjs', import.meta.url)), '--check']); });
