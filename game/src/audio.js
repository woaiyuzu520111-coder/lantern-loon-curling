// Synthesised rink audio: stone rumble, granite clacks, broom swishes
// and a soft clubhouse chime. No audio files, everything is WebAudio.

let ctx = null;
let muted = false;
let rumble = null;

export function setMuted(value) {
  muted = value;
  if (muted) stopRumble();
}

export function isMuted() {
  return muted;
}

function ensureContext() {
  if (muted) return null;
  if (!ctx) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    ctx = new AudioCtor();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function noiseBuffer(context, seconds) {
  const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

export function startRumble() {
  const context = ensureContext();
  if (!context || rumble) return;
  const source = context.createBufferSource();
  source.buffer = noiseBuffer(context, 2);
  source.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 240;
  const gain = context.createGain();
  gain.gain.value = 0.0;
  gain.gain.linearRampToValueAtTime(0.06, context.currentTime + 0.4);
  source.connect(filter).connect(gain).connect(context.destination);
  source.start();
  rumble = { source, gain, filter };
}

export function updateRumble(speed, sweeping) {
  if (!rumble || !ctx) return;
  const target = Math.min(0.11, 0.02 + speed * 0.025) * (sweeping ? 1.25 : 1);
  rumble.gain.gain.setTargetAtTime(target, ctx.currentTime, 0.12);
  rumble.filter.frequency.setTargetAtTime(180 + speed * 90, ctx.currentTime, 0.12);
}

export function stopRumble() {
  if (!rumble || !ctx) return;
  const { source, gain } = rumble;
  rumble = null;
  gain.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
  setTimeout(() => { try { source.stop(); } catch { /* already stopped */ } }, 500);
}

export function clack(strength) {
  const context = ensureContext();
  if (!context) return;
  const now = context.currentTime;
  const osc = context.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(1900 + Math.random() * 500, now);
  osc.frequency.exponentialRampToValueAtTime(700, now + 0.07);
  const gain = context.createGain();
  gain.gain.setValueAtTime(Math.min(0.35, 0.08 + strength * 0.22), now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
  osc.connect(gain).connect(context.destination);
  osc.start(now);
  osc.stop(now + 0.14);
}

export function sweepSwish() {
  const context = ensureContext();
  if (!context) return;
  const now = context.currentTime;
  const source = context.createBufferSource();
  source.buffer = noiseBuffer(context, 0.18);
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(900, now);
  filter.frequency.linearRampToValueAtTime(1600, now + 0.15);
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.05, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
  source.connect(filter).connect(gain).connect(context.destination);
  source.start(now);
}

export function chime(happy) {
  const context = ensureContext();
  if (!context) return;
  const notes = happy ? [659.25, 783.99, 1046.5] : [392, 329.63, 261.63];
  notes.forEach((freq, i) => {
    const now = context.currentTime + i * 0.14;
    const osc = context.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    osc.connect(gain).connect(context.destination);
    osc.start(now);
    osc.stop(now + 0.6);
  });
}
