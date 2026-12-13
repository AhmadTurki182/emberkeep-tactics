// Emberkeep Tactics — sound: small synthesised WebAudio blips, no audio files.
// The context starts on the first user gesture; every call before that is silent.
let ctx = null;
let muted = false;

function ensureCtx() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  } catch {
    ctx = null;
  }
  return ctx;
}

export function soundMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

/** One short tone: frequency, length in seconds, wave shape, volume. */
export function blip(freq, seconds, type, volume) {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  try {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume || 0.08, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + seconds);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + seconds);
  } catch {
    // Sound is garnish; a failure here must never break the game.
  }
}

export const sfx = {
  select() { blip(520, 0.07, 'triangle', 0.06); },
  move() { blip(330, 0.09, 'sine', 0.07); blip(440, 0.08, 'sine', 0.05); },
  hit() { blip(180, 0.12, 'square', 0.09); blip(120, 0.14, 'sawtooth', 0.06); },
  miss() { blip(240, 0.16, 'sine', 0.06); },
  heal() { blip(660, 0.12, 'sine', 0.06); blip(880, 0.16, 'sine', 0.05); },
  skill() { blip(740, 0.1, 'triangle', 0.07); blip(990, 0.14, 'triangle', 0.06); },
  turn() { blip(392, 0.08, 'triangle', 0.05); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.22, 'triangle', 0.08), i * 130)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => blip(f, 0.25, 'sine', 0.07), i * 150)); },
};
