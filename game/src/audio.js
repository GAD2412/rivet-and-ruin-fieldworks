export function createAudio() {
  let context;
  let muted = false;
  function play(frequency = 220, duration = 0.08, type = 'triangle', gain = 0.035) {
    if (muted) return;
    context ??= new AudioContext();
    const oscillator = context.createOscillator();
    const volume = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, context.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(28, frequency * 0.55), context.currentTime + duration);
    volume.gain.setValueAtTime(gain, context.currentTime);
    volume.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
    oscillator.connect(volume);
    volume.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + duration);
  }
  return {
    snap() { play(540, 0.045); },
    strain() { play(150, 0.12, 'sawtooth', 0.012); },
    impact() { play(95, 0.18, 'square', 0.05); },
    boost() { play(125, 0.14, 'sawtooth', 0.025); },
    win() { play(660, 0.32, 'sine', 0.045); setTimeout(() => play(880, 0.38, 'sine', 0.035), 120); },
    setMuted(value) { muted = value; },
    get muted() { return muted; },
  };
}
