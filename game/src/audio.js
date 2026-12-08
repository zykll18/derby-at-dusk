// Synthesised sound only: a kick thump, the referee's whistle, a goal cheer arpeggio and
// UI clicks, all from one oscillator/noise pair so the game ships no audio files.
// M toggles mute; everything is created lazily on the first user gesture.

export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (context !== null) return context;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = 0.22;
    master.connect(context.destination);
    return context;
  }

  function tone(freq, dur, type, gain, when = 0, slideTo = null) {
    if (muted || !ensure()) return;
    const t0 = context.currentTime + when;
    const osc = context.createOscillator();
    const g = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, gain, when = 0, lowpass = 1200) {
    if (muted || !ensure()) return;
    const t0 = context.currentTime + when;
    const len = Math.max(1, Math.floor(context.sampleRate * dur));
    const buffer = context.createBuffer(1, len, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = context.createBufferSource();
    src.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const g = context.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t0);
  }

  return {
    unlock() { ensure(); if (context && context.state === 'suspended') context.resume(); },
    toggleMute() { muted = !muted; return muted; },
    isMuted() { return muted; },
    click() { tone(660, 0.07, 'triangle', 0.25); },
    kick(power = 1) {
      tone(150 + 60 * power, 0.12, 'sine', 0.5);
      noise(0.08, 0.3 * power, 0, 900);
    },
    bounce() { tone(220, 0.05, 'sine', 0.12); },
    whistle(long = false) {
      tone(2350, long ? 0.5 : 0.16, 'square', 0.1);
      tone(2350, long ? 0.5 : 0.16, 'square', 0.1, long ? 0.55 : 0.2);
      if (long) tone(2350, 0.5, 'square', 0.1, 1.1);
    },
    goal() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((freq, i) => tone(freq, 0.22, 'triangle', 0.3, i * 0.09));
      noise(0.7, 0.16, 0.05, 2400);
    },
    conceded() {
      tone(392, 0.25, 'triangle', 0.25);
      tone(311, 0.35, 'triangle', 0.25, 0.22);
    },
  };
}
