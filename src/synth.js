// Pure bell synthesis: a sum of decaying sine partials. No samples are loaded.
import { PARTIALS, ATTACK_SECONDS, BELL_SECONDS } from './constants.js';

export function renderBell(hz, sampleRate, seconds = BELL_SECONDS) {
  const out = new Float32Array(Math.floor(seconds * sampleRate));
  const total = PARTIALS.reduce((sum, p) => sum + p.gain, 0);
  for (const { ratio, gain, tau } of PARTIALS) {
    const step = (2 * Math.PI * hz * ratio) / sampleRate;
    const decay = Math.exp(-1 / (tau * sampleRate));
    let level = gain / total;
    for (let i = 0; i < out.length; i++) {
      out[i] += level * Math.sin(step * i);
      level *= decay;
    }
  }
  const attack = Math.floor(ATTACK_SECONDS * sampleRate);
  const release = Math.floor(0.8 * sampleRate);
  for (let i = 0; i < attack; i++) out[i] *= i / attack;
  for (let i = 0; i < release; i++) out[out.length - 1 - i] *= i / release;
  return out;
}
