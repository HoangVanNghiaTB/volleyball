// Âm thanh tổng hợp bằng Web Audio, không cần file.
// Trình duyệt chỉ cho phát sau khi người dùng bấm vào trang.

export function createAudio() {
  let context;
  let noiseBuffer;
  let muted = false;

  function ensure() {
    if (!context) {
      const Context = window.AudioContext ?? window.webkitAudioContext;
      if (!Context) return false;
      context = new Context();
      noiseBuffer = context.createBuffer(1, context.sampleRate * 0.3, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (context.state === 'suspended') context.resume();
    return true;
  }

  // Âm lượng giảm dần về 0 trong khoảng duration
  function envelope(volume, start, duration) {
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    gain.connect(context.destination);
    return gain;
  }

  function tone(frequency, duration, volume, { type = 'sine', to = frequency, delay = 0 } = {}) {
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
    oscillator.connect(envelope(volume, start, duration));
    oscillator.start(start);
    oscillator.stop(start + duration);
  }

  function noise(duration, volume, cutoff) {
    const start = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    source.connect(filter).connect(envelope(volume, start, duration));
    source.start(start);
    source.stop(start + duration);
  }

  const SOUNDS = {
    hit: () => { noise(0.09, 0.5, 1800); tone(190, 0.1, 0.35, { to: 90 }); },
    spike: () => { noise(0.14, 0.9, 3500); tone(150, 0.16, 0.5, { to: 55 }); },
    floor: () => { noise(0.1, 0.35, 700); tone(110, 0.16, 0.4, { to: 55 }); },
    net: () => noise(0.18, 0.2, 900),
    jump: () => noise(0.08, 0.12, 500),
    land: () => noise(0.1, 0.18, 350),
    whistle: () => { tone(2100, 0.25, 0.12, { type: 'square' }); tone(2350, 0.25, 0.08, { type: 'square' }); },
    good: () => { tone(660, 0.12, 0.2); tone(990, 0.2, 0.2, { delay: 0.1 }); },
    bad: () => { tone(330, 0.15, 0.2, { type: 'triangle' }); tone(220, 0.25, 0.2, { type: 'triangle', delay: 0.12 }); },
  };

  return {
    unlock: ensure,
    play(name) {
      if (!muted && ensure()) SOUNDS[name]();
    },
    setMuted(value) {
      muted = value;
    },
  };
}
