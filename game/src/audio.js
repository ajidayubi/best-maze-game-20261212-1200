// Tiny WebAudio synth: no files, no network. Every sound is a few
// oscillators shaped by hand — steps, chimes, stings and arpeggios.

let ctx = null;
let muted = false;

export function ensureAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, { type = 'sine', dur = 0.18, gain = 0.12, slideTo = null, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst({ dur = 0.25, gain = 0.1, from = 900, to = 200, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(from, t0);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), t0 + dur);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  source.connect(filter).connect(amp).connect(ctx.destination);
  source.start(t0);
}

const SOUNDS = {
  step() {
    noiseBurst({ dur: 0.06, gain: 0.025, from: 500, to: 220 });
  },
  chalk() {
    noiseBurst({ dur: 0.12, gain: 0.05, from: 2400, to: 1400 });
  },
  pulse() {
    tone(320, { type: 'sine', dur: 0.55, gain: 0.1, slideTo: 980 });
    noiseBurst({ dur: 0.4, gain: 0.045, from: 600, to: 2600 });
  },
  key() {
    tone(880, { type: 'triangle', dur: 0.22, gain: 0.14 });
    tone(1318, { type: 'triangle', dur: 0.3, gain: 0.14, delay: 0.09 });
    tone(1760, { type: 'sine', dur: 0.42, gain: 0.1, delay: 0.18 });
  },
  ember() {
    tone(1046, { type: 'sine', dur: 0.16, gain: 0.09 });
    tone(1568, { type: 'sine', dur: 0.24, gain: 0.07, delay: 0.06 });
  },
  caught() {
    tone(220, { type: 'sawtooth', dur: 0.5, gain: 0.13, slideTo: 55 });
    noiseBurst({ dur: 0.45, gain: 0.12, from: 1800, to: 120 });
  },
  floorclear() {
    [523, 659, 784, 1046].forEach((freq, i) =>
      tone(freq, { type: 'triangle', dur: 0.34, gain: 0.13, delay: i * 0.11 }));
    noiseBurst({ dur: 0.7, gain: 0.05, from: 300, to: 90, delay: 0.05 });
  },
  finish() {
    [523, 659, 784, 1046, 1318, 1568].forEach((freq, i) =>
      tone(freq, { type: 'triangle', dur: 0.5, gain: 0.14, delay: i * 0.13 }));
    tone(262, { type: 'sine', dur: 1.4, gain: 0.1, delay: 0.1 });
  },
  start() {
    tone(392, { type: 'triangle', dur: 0.2, gain: 0.11 });
    tone(587, { type: 'triangle', dur: 0.3, gain: 0.11, delay: 0.1 });
  },
};

export function playSound(name) {
  const fn = SOUNDS[name];
  if (fn) fn();
}
