// The library work happens here, in this browser, away from the page. The only things it ever fetches are the engine's own file; nothing is sent anywhere.
import { Job } from './job.js'; import { explain } from '../card/card.js';
const sync = b => new Uint8Array(new FileReaderSync().readAsArrayBuffer(b)); let engine, job;
onmessage = async ({ data: m }) => {
  let last = 0; const say = p => { const t = performance.now(); if (p.step === 'writing' || p.step === 'reading') { if (t - last < 80) return; last = t; } postMessage({ progress: p }); };
  try {
    engine ??= await (async () => { const r = await fetch(m.engine); if (!r.ok) throw new Error('The library engine could not be loaded. Check your connection and try again.'); return WebAssembly.compile(await r.arrayBuffer()); })();
    if (m.do !== 'write') { let memory = null; try { memory = await (await navigator.storage.getDirectory()).getDirectoryHandle(m.practice ? 'practice-library' : 'tau-library', { create: true }); } catch { /* a private window: no copies are kept */ } job = new Job({ card: m.card, memory, engine, sync, say }); }
    postMessage({ done: m.do === 'look' ? await job.look() : m.do === 'plan' ? await job.plan(m.songs, m.even) : await job.write() });
  } catch (e) { postMessage({ failed: explain(e) || 'It was cancelled.' }); }
};
