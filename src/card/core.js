// Putting TAU itself on a card, or bringing it up to date, from a release zip. Worked out before anything is written.
import { same, sha256 } from './bytes.js';
import { unzip } from './tmeter.js';
import { planMeters } from './install.js';
import { Card, CardError, CORE, BIN, PRESETS } from './card.js';

const LIMIT = 32 * 1024 * 1024, HOME = `Cores/${CORE}/`, MUST = [...['core', 'data', 'audio', 'video', 'input', 'interact', 'variants'].map(n => `${HOME}${n}.json`), 'Platforms/tau.json'];
/* the Pocket's own lists of cores; it makes them again, and without that a new core stays invisible */
const LISTS = ['core_viewby_platform', 'corelist_cache', 'cores_cache', 'platform_viewby_category', 'platforms_cache'].map(n => `System/${n}.bin`);
/* what a release may bring: never music, a library, saved data or the listener's own meters and themes */
const MAY = p => p.startsWith(HOME) || p.startsWith(`Assets/tau/${CORE}/`) || /^Assets\/tau\/common\/(tau-lang-[\w.-]+|tau-presets\/[0-9a-f]+\/[\w.-]+)$/.test(p) || p === 'Platforms/tau.json' || p === 'Platforms/_images/tau.bin';
const json = b => JSON.parse(new TextDecoder().decode(b)), num = v => v.split(/[.-]/).slice(0, 3).map(n => +n || 0);
export const older = (a, b) => { const x = num(a), y = num(b), i = x.findIndex((n, k) => n !== y[k]); return i >= 0 && x[i] < y[i]; };

/* a release zip -> { version, files: Map(path -> bytes) }. want: the SHA-256 it must have */
export async function readRelease(bytes, want) {
  if (want && await sha256(bytes) !== want) throw new CardError('The download of TAU did not arrive in one piece. Please try again.');
  const { files, why } = await unzip(bytes, LIMIT); if (why.length) throw new CardError(`This zip cannot be used. ${why[0]}.`);
  const out = new Map(); for (const [p, b] of files) { if (!p.includes('/') || p.startsWith('__MACOSX/') || /(^|\/)(\._|\.DS_Store$)/.test(p)) continue; if (!MAY(p)) throw new CardError(files.has(HOME + 'core.json') ? `This zip holds a file that does not belong to TAU: ${p}` : 'This is not a TAU release. Choose the zip whose name starts with alfatreze.TAU_ and a number.'); out.set(p, b); }
  let meta; try { for (const p of MUST) json(out.get(p)); const c = json(out.get(HOME + 'core.json')).core; meta = c.metadata; if (`${meta.author}.${meta.shortname}` !== CORE || !/^\d+\.\d+\.\d+/.test(meta.version) || !c.cores.every(x => out.get(HOME + x.filename)?.length)) throw 0; } catch { throw new CardError('This is not a whole TAU release.'); }
  return { version: meta.version, date: meta.date_release, files: out };
}
/* gone: files of older releases that this one no longer uses */
export async function planCore(card, release, gone = []) {
  let had = null, broken = false; try { had = await card.tau(); } catch (e) { if (!(e instanceof CardError)) throw e; broken = true; }
  const files = [], steps = [], warnings = [], v = release.version, back = had && older(v, had.version);
  // presets a meter already has on the card are the listener's: changed, renamed and deleted ones stay so. Same rule as Tau Omega (package.rs, kept_for_user)
  const theirs = new Set(); for (const path of release.files.keys()) if (path.startsWith(PRESETS) && path.endsWith('/index.tpi') && await card.read(path)) theirs.add(path.slice(0, -9));
  for (const [path, after] of release.files) { if (theirs.has(path.slice(0, path.lastIndexOf('/') + 1))) continue; const before = await card.read(path); if (!before || !same(before, after)) files.push({ path, before, after }); }
  // the core's own description goes last: until then the card still says what it had, so an install that was cut short is offered again
  // and a preset list after its presets, because a folder with a list counts as complete
  const turn = f => f.path === HOME + 'core.json' ? 2 : f.path.endsWith('/index.tpi') ? 1 : 0; files.sort((a, b) => turn(a) - turn(b)); const changed = files.length;
  // what older versions left behind, unless another core still reads it
  const others = []; try { for await (const [n, d] of (await card.dir('Cores')).entries()) if (d.kind === 'directory' && n !== CORE) { const c = await card.read(`Cores/${n}/core.json`); try { if (json(c).core.metadata.platform_ids.includes('tau')) others.push(n); } catch { /* not a core one can read */ } } } catch (e) { if (e.name !== 'NotFoundError') throw e; }
  let left = 0; if (!others.length) for (const path of gone) { const before = release.files.has(path) ? null : await card.read(path); if (before) { files.push({ path, before, after: null }); left++; } }
  // a list of meters made for the old version comes up to date with the new one
  const next = { name: card.name, tau: Card.prototype.tau, read: async p => { const f = files.find(x => x.path === p); return f ? f.after : card.read(p); } }; let meters = null;
  if (await card.read(BIN)) try { meters = await planMeters(next, []); warnings.push(...meters.warnings); } catch (e) { if (!(e instanceof CardError)) throw e; warnings.push(e.message); }
  if (meters?.files.length) { const at = files.findIndex(f => f.path === HOME + 'core.json'); files.splice(at < 0 ? files.length : at, 0, ...meters.files); }
  if (!files.length) return { steps: [`TAU ${v} is on this card, and every file is right`], warnings, files, had, version: v };
  if (changed) steps.push(back ? `Go back from TAU ${had.version} to ${v}` : !had ? `${broken ? 'Repair' : 'Install'} TAU ${v}` : older(had.version, v) ? `Update TAU ${had.version} to ${v}` : `Repair TAU ${v}: ${changed} ${changed === 1 ? 'file is' : 'files are'} missing or different`);
  if (back) warnings.push('The card has a newer TAU than this one. The older one may not read settings and saved data made by the newer one.');
  if (meters?.files.length) steps.push(...meters.steps.filter(s => !/^Keep/.test(s)));
  if (left) steps.push(`Remove ${left} ${left === 1 ? 'file' : 'files'} an older TAU left behind`);
  for (const path of LISTS) { const before = await card.read(path); if (before) files.push({ path, before, after: null }); }
  steps.push('Have the Pocket read its list of cores again'); if (had || broken) steps.push('Keep your music, library, settings, saved data, presets and added meters');
  return { steps, warnings, files, had, version: v };
}
