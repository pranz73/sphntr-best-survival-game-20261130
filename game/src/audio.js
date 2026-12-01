// Tiny WebAudio sound effects: plain oscillators, no audio files, no
// network. Created lazily on the first user gesture (browsers require it).
let ctx = null;
let muted = false;

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function unlockAudio() { ensureCtx(); }

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() { return muted; }

function tone(freq, durSec, type, vol, slideTo) {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t0 = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + durSec);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + durSec);
  osc.connect(gain).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + durSec + 0.02);
}

export const sfx = {
  chop() { tone(180, 0.09, 'square', 0.12, 90); },
  pickup() { tone(660, 0.12, 'sine', 0.14, 990); },
  shard() { tone(880, 0.25, 'sine', 0.14, 1320); },
  build() { tone(220, 0.18, 'triangle', 0.16, 330); tone(440, 0.22, 'triangle', 0.1, 660); },
  eat() { tone(300, 0.12, 'sine', 0.12, 420); },
  hurt() { tone(140, 0.2, 'sawtooth', 0.14, 70); },
  wispDie() { tone(520, 0.3, 'sine', 0.12, 120); },
  beacon() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'sine', 0.14), i * 110)); },
  dawn() { tone(392, 0.35, 'sine', 0.1, 523); },
  denied() { tone(110, 0.15, 'square', 0.1, 80); },
};
