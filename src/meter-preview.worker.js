// The pinned lab supplies the renderers, signal model, themes and factory presets.
// Only its library script runs here. The standalone editor UI is left untouched.
let data;
const active = new Map();
let interval;

function createPreview(key, presetIndex, full) {
  const meter = data.schema.meters.find(item => item.key === key);
  const preset = meter.presets[presetIndex];
  const params = Object.fromEntries(meter.params.map(param => [param.key, param.default]));
  Object.assign(params, preset?.values);
  const box = data.views.rects[full ? 'full' : 'small'];
  const theme = self.TauTheme.makeTheme(data, 0, false, 7, 360);
  const fb = new self.TauFb.Fb(400, 360);
  fb.barReady = true;
  for (let y = 0; y < 360; y++) fb._fill(0, y, 400, 1, theme.gradAt(y));
  const meterModule = self.TauMeters[key];
  const st = meterModule.state();
  const levels = self.TauBallistics.newSpec();
  const signal = self.TauAudio.demo(1);
  const bg = theme.gradAt(box.y + (box.h >> 1));
  let frame = 0;
  return {
    key, preset: preset?.name,
    step() {
      const { spec, wave, paused } = signal(frame);
      self.TauBallistics.specStep(levels, spec);
      const rms = Math.trunc(levels.reduce((sum, level) => sum + level, 0) / 16 * 24575 / 255 * .55);
      const corr = Math.round(Math.sin(frame * .029) * 200);
      meterModule.tick({
        fb, x: box.x, y: box.y, w: box.w, h: box.h, bg, theme,
        spec: levels, wave, paused, p: params, st, force: frame === 0, dt_ms: 26, timed: false,
        stats: { rms_l: rms, rms_r: Math.trunc(rms * .82), corr, peak_l: rms * 2, peak_r: Math.trunc(rms * 1.64) },
      });
      frame++;
    },
    send(slot) {
      const rgba = fb.rgba();
      const pixels = new Uint8ClampedArray(box.w * box.h * 4);
      for (let row = 0; row < box.h; row++) {
        const start = ((box.y + row) * 400 + box.x) * 4;
        pixels.set(rgba.subarray(start, start + box.w * 4), row * box.w * 4);
      }
      self.postMessage({ type: 'frame', slot, key, preset: preset?.name, pixels, width: box.w, height: box.h }, [pixels.buffer]);
    },
  };
}

function updateClock() {
  if (active.size && !interval) {
    interval = setInterval(() => {
      for (const [slot, preview] of active) {
        preview.step();
        preview.step();
        preview.send(slot);
      }
    }, 52);
  } else if (!active.size && interval) {
    clearInterval(interval);
    interval = undefined;
  }
}

self.onmessage = async ({ data: message }) => {
  if (message.type === 'init') {
    try {
      data = message.registry;
      const url = URL.createObjectURL(new Blob([message.library], { type: 'text/javascript' }));
      try { importScripts(url); } finally { URL.revokeObjectURL(url); }
      await Promise.all(message.keys.map(key => self.TauMeters[key].ready?.()));
      const presets = Object.fromEntries(data.schema.meters
        .filter(meter => message.keys.includes(meter.key))
        .map(meter => [meter.key, meter.presets.map(preset => preset.name)]));
      self.postMessage({ type: 'ready', presets });
      for (const key of message.keys) {
        const still = createPreview(key, 0, false);
        for (let index = 0; index < 38; index++) still.step();
        still.send('still');
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    } catch (error) {
      self.postMessage({ type: 'error', message: error.message });
    }
    return;
  }
  if (message.type === 'show') {
    const preview = createPreview(message.key, message.preset, message.slot === 'hero');
    for (let index = 0; index < 38; index++) preview.step();
    preview.send(message.slot);
    if (message.live) active.set(message.slot, preview);
    else active.delete(message.slot);
  } else if (message.type === 'hide') {
    active.delete(message.slot);
  }
  updateClock();
};
