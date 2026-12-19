// Each stroke overlaps the previous one so dragging produces a continuous texture.
// Values are the filter's start/end frequencies, grain length and gain.
const strokes = {
  brush: [1320, 650, 0.185, 0.24],
  sweep: [970, 490, 0.24, 0.24],
  scrape: [1950, 1200, 0.15, 0.19],
  sponge: [840, 460, 0.17, 0.26],
  water: [2400, 1050, 0.19, 0.19],
  paint: [620, 310, 0.18, 0.29],
};

const melodies = {
  step: [659, 880],
  finish: [523, 659, 784, 1047, 1319],
  room: [784, 659, 523],
};

export class WorkshopAudio {
  enabled = true;
  lastPlayed = new Map();

  unlock() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!this.enabled || !Audio) return;
    if (!this.context) {
      try {
        this.context = new Audio();
      } catch {
        return; // Sound is optional on devices that block Web Audio.
      }
      const ctx = this.context;
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const samples = this.noise.getChannelData(0);
      // Soften the top end of the shared noise before filtering it for each tool.
      const smoothing = 1 - Math.exp(-2 * Math.PI * 2200 / ctx.sampleRate);
      let sample = 0;
      for (let i = 0; i < samples.length; i++) {
        sample += smoothing * (Math.random() * 2 - 1 - sample);
        samples[i] = sample;
      }
    }
    if (!this.output) {
      this.output = this.context.createGain();
      this.output.connect(this.context.destination);
    }
    if (this.context.state !== 'running') this.context.resume().catch(() => {});
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled && this.output) {
      // A fresh output on unmute keeps scheduled celebration notes silent.
      this.output.gain.setTargetAtTime(0, this.context.currentTime, 0.004);
      this.output = null;
      this.lastPlayed.clear();
    }
  }

  play(name, intensity = 1) {
    if (!this.enabled || !(intensity > 0)) return;
    if (!this.output) this.unlock();
    if (!this.output) return;
    const ctx = this.context;
    const now = ctx.currentTime;
    const stroke = strokes[name];
    const melody = melodies[name];
    const gap = melody ? 0.2 : stroke ? 0.052 : 0.07;
    const interval = now - (this.lastPlayed.get(name) ?? -Infinity);
    if (interval < gap) return;
    this.lastPlayed.set(name, now);
    const volume = Math.min(1, intensity);
    const pitch = 0.91 + Math.random() * 0.18;

    const tone = (from, to, length, level, delay = 0) => {
      const start = now + delay;
      const voice = ctx.createOscillator();
      voice.frequency.setValueAtTime(from, start);
      voice.frequency.exponentialRampToValueAtTime(to, start + length * 0.5);
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0, start);
      amp.gain.linearRampToValueAtTime(level * volume, start + 0.005);
      amp.gain.exponentialRampToValueAtTime(0.00001, start + length);
      voice.connect(amp).connect(this.output);
      voice.start(start);
      voice.stop(start + length);
    };

    const friction = (from, to, length, level, delay = 0) => {
      const start = now + delay;
      const source = ctx.createBufferSource();
      source.buffer = this.noise;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(from * pitch, start);
      filter.frequency.exponentialRampToValueAtTime(to * pitch, start + length);
      source.connect(filter);
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0, start);
      amp.gain.linearRampToValueAtTime(level * volume, start + length * 0.22);
      amp.gain.linearRampToValueAtTime(0, start + length);
      filter.connect(amp).connect(this.output);
      source.start(start, Math.random() * (1 - length), length);
    };

    if (stroke) {
      friction(...stroke);
      if (name === 'scrape') {
        // The flexible blade catches and releases in short, irregular pulses.
        friction(805, 310, 0.052, 0.30, Math.random() * 0.036);
        if (interval > 0.15) tone(298 * pitch, 182, 0.12, 0.044);
      } else if (name === 'brush') {
        friction(2800, 1300, 0.042, 0.08, 0.036);
      } else if ((name === 'sponge' || name === 'water') && (interval > 0.15 || Math.random() < 0.33)) {
        const bubble = (name === 'water' ? 740 : 412) * (0.8 + Math.random() * 0.6);
        tone(bubble, bubble * 1.9, 0.17, 0.052, Math.random() * 0.04);
        tone(bubble * 1.3, bubble * 1.7, 0.08, 0.029, 0.055);
      }
      return;
    }

    if (melody) {
      melody.forEach((note, i) => {
        tone(note, note, 0.55, 0.106, i * 0.105);
        tone(note * 2, note * 2, 0.27, 0.017, i * 0.105);
      });
      return;
    }

    switch (name) {
      case 'knock':
        friction(1420, 440, 0.057, 0.38);
        tone(256 * pitch, 235 * pitch, 0.24, 0.14);
        tone(580 * pitch, 565 * pitch, 0.13, 0.085);
        tone(1085 * pitch, 989, 0.085, 0.041);
        break;
      case 'shatter':
        friction(2700, 1060, 0.13, 0.16);
        [1319, 1760, 2093, 987, 1568, 1175].forEach((note, i) => {
          const hz = note * pitch;
          const delay = i * 0.033 + Math.random() * 0.04;
          tone(hz, hz * 0.996, 0.41, 0.052 / (1 + i * 0.36), delay);
          tone(hz * 2.14, hz * 2.14, 0.125, 0.011, delay);
        });
        break;
      case 'snap':
        tone(640, 390, 0.11, 0.13);
        tone(1047, 1047, 0.24, 0.068, 0.044);
        break;
      case 'pop':
        tone(338 * pitch, 865, 0.126, 0.109);
        break;
      case 'sew':
        friction(1990, 720, 0.09, 0.19);
        tone(987 * pitch, 742, 0.065, 0.064);
        tone(543 * pitch, 415, 0.06, 0.064, 0.05);
        break;
      case 'turn':
        friction(650, 970, 0.092, 0.19);
        tone(425 * pitch, 270, 0.085, 0.084);
        tone(720 * pitch, 465, 0.055, 0.058, 0.035);
        break;
      case 'tap':
        tone(540 * pitch, 335, 0.115, 0.103);
        break;
    }
  }
}
