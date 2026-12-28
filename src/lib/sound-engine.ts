// Clean Web Audio API synthesizer for live auction sound effects (respects user gesture & volume)

let audioCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq: number, duration: number, type: OscillatorType, volume: number, delay = 0) {
  const ctx = getAudioCtx();
  if (!ctx || volume <= 0) return;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  const safeGain = Math.max(0.001, Math.min(0.45, volume * 0.35));
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(safeGain, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playBidSound(volume = 0.5) {
  playTone(587.33, 0.09, 'triangle', volume, 0);
  playTone(880, 0.14, 'sine', volume, 0.06);
}

export function playOutbidSound(volume = 0.5) {
  playTone(440, 0.1, 'sawtooth', volume * 0.6, 0);
  playTone(329.63, 0.16, 'triangle', volume * 0.7, 0.08);
}

export function playSoldSound(volume = 0.5) {
  // Gavel strike + triumphant stadium chord
  playTone(160, 0.08, 'square', volume * 0.65, 0);
  playTone(140, 0.1, 'square', volume * 0.55, 0.11);
  playTone(523.25, 0.28, 'triangle', volume, 0.18);
  playTone(659.25, 0.28, 'triangle', volume * 0.9, 0.22);
  playTone(783.99, 0.42, 'sine', volume, 0.26);
}

export function playUnsoldSound(volume = 0.5) {
  playTone(220, 0.15, 'sine', volume * 0.55, 0);
  playTone(174.61, 0.22, 'sine', volume * 0.5, 0.1);
}
