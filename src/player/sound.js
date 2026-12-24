// Turns what the browser hears (an AnalyserNode with 1,024 samples) into what the Pocket's measuring circuits give the player.
export function fromSound(freq, time, hz = 44100) {
  const level = new Uint8Array(16), wave = new Uint32Array(256), bin = hz / 2 / freq.length; let peak = 0;
  for (let b = 0; b < 16; b++) {      // sixteen bands, half an octave each, from 60 Hz
    const lo = Math.min(freq.length - 1, Math.floor(60 * 2 ** (b / 2) / bin)), hi = Math.min(freq.length - 1, Math.max(lo, Math.floor(60 * 2 ** ((b + 1) / 2) / bin) - 1)); let sum = 0;
    for (let i = lo; i <= hi; i++) sum += freq[i]; level[b] = Math.round(sum / (hi - lo + 1));
  }
  for (let i = 0; i < 256; i++) { const at = Math.floor(i * (time.length - 1) / 255), a = (time[at] - 128) * 255, b = (time[Math.min(time.length - 1, at + 1)] - 128) * 255, lo = Math.min(a, b), hi = Math.max(a, b); wave[i] = ((lo & 0xFFFF) << 16 | hi & 0xFFFF) >>> 0; peak = Math.max(peak, Math.abs(a), Math.abs(b)); }
  peak = Math.min(32767, peak); return { level, wave, l: peak, r: peak, corr: .8 };
}
const NEAR = { indigo: 'CLASSIC_INDIGO', red: 'CLASSIC_RED', green: 'CLASSIC_GREEN', blue: 'CLASSIC_BLUE', yellow: 'CLASSIC_YELLOW', pink: 'CLASSIC_PINK', orange: 'CLASSIC_ORANGE', silver: 'CLASSIC_SILVER', gbc_kiwi: 'TRANS_GREEN', gbc_dandelion: 'CLASSIC_YELLOW', gbc_teal: 'CLASSIC_GREEN', gbc_grape: 'TRANS_PURPLE', gbc_berry: 'CLASSIC_RED', gbc_gold: 'CLASSIC_YELLOW', black: 'WHITE' };
/* The player's accent that goes with a Pocket's colour. */
export const FINISH_ACCENT = finish => NEAR[finish] ?? (finish.startsWith('alumin') ? 'ALUMINUM' : finish.toUpperCase());
