// Web Audio playback of synthesised bells. Also usable with an OfflineAudioContext.
import { renderBell } from './synth.js';
import { strikeHz } from './constants.js';

export class Bells {
  constructor(context, volume = 0.7) {
    this.context = context;
    this.buffers = new Map();
    this.voices = new Set();

    this.input = context.createGain();
    this.input.gain.value = 0.45;
    const limiter = context.createDynamicsCompressor(); // overlapping tails add up
    limiter.threshold.value = -10;
    limiter.knee.value = 6;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.25;
    this.volume = context.createGain();
    this.volume.gain.value = volume;
    this.input.connect(limiter).connect(this.volume).connect(context.destination);
  }

  buffer(bell, stage) {
    const hz = strikeHz(bell, stage);
    let buffer = this.buffers.get(hz);
    if (!buffer) {
      const samples = renderBell(hz, this.context.sampleRate);
      buffer = this.context.createBuffer(1, samples.length, this.context.sampleRate);
      buffer.getChannelData(0).set(samples);
      this.buffers.set(hz, buffer);
    }
    return buffer;
  }

  /** Render the buffers for a stage ahead of time so the first strikes are not late. */
  prepare(stage) {
    for (let bell = 1; bell <= stage; bell++) this.buffer(bell, stage);
  }

  strike(bell, stage, when) {
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = this.buffer(bell, stage);
    source.connect(gain).connect(this.input);
    const voice = { source, gain, when };
    this.voices.add(voice);
    source.onended = () => {
      this.voices.delete(voice);
      gain.disconnect();
    };
    source.start(when);
  }

  /** Cancel strikes that are scheduled but have not sounded; ringing bells carry on. */
  cancelPending() {
    const now = this.context.currentTime;
    for (const voice of this.voices) {
      if (voice.when > now) this.stopVoice(voice);
    }
  }

  /** Damp everything quickly (used when the method changes). */
  silence() {
    const now = this.context.currentTime;
    for (const voice of this.voices) {
      if (voice.when > now) {
        this.stopVoice(voice);
      } else {
        voice.gain.gain.setValueAtTime(1, now);
        voice.gain.gain.linearRampToValueAtTime(0, now + 0.08);
        voice.source.stop(now + 0.09);
        this.voices.delete(voice);
      }
    }
  }

  stopVoice(voice) {
    voice.source.onended = null;
    voice.source.stop();
    voice.gain.disconnect();
    this.voices.delete(voice);
  }
}
