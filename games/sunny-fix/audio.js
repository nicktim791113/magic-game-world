// Short contact sounds for taps. A drag uses a single continuous voice below.
// Start/end frequency, duration and grain gain.
const strokes = {
  brush: [1320, 650, 0.185, 0.24],
  sweep: [970, 490, 0.24, 0.24],
  duster: [1650, 740, 0.25, 0.15],
  spray: [1250, 2450, 0.22, 0.18],
  scrape: [1950, 1200, 0.15, 0.19],
  sponge: [840, 460, 0.17, 0.26],
  water: [2400, 1050, 0.19, 0.19],
  vacuum: [380, 670, 0.29, 0.24],
  paint: [620, 310, 0.18, 0.29],
};

// Pulse rate and depth model the bristles, rubber edge and suction motor.
const textures = {
  brush: [23, .31], sweep: [11, .27], duster: [5, .18], spray: [37, .15],
  scrape: [29, .42], sponge: [9, .23], vacuum: [6, .07], paint: [13, .24],
};
// Hard surfaces brighten the contact, while cloth and foam damp the treble.
const materials = {
  glass: 1.22, wood: .94, mud: .71, foam: .78, fabric: .64,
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
      this.noise = ctx.createBuffer(1, 2 * ctx.sampleRate, ctx.sampleRate);
      const samples = this.noise.getChannelData(0);
      // Soften the top end of the shared noise before filtering it for each tool.
      const smoothing = 1 - Math.exp(-2 * Math.PI * 2200 / ctx.sampleRate);
      let sample = 0;
      for (let i = 0; i < samples.length; i++) {
        sample += smoothing * (Math.random() * 2 - 1 - sample);
        samples[i] = sample;
      }
      // Keep headroom even when a tool, a falling shard and a reward overlap.
      this.master = ctx.createWaveShaper();
      this.master.curve = Float32Array.from({ length: 1025 },
        (_, i) => .55 * Math.tanh(1.4 * (i / 512 - 1)));
      this.master.connect(ctx.destination);
    }
    if (!this.output) {
      this.output = this.context.createGain();
      this.output.connect(this.master);
    }
    if (this.context.state !== 'running') this.context.resume().catch(() => {});
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled && this.output) {
      this.stopStroke();
      // A fresh output on unmute keeps scheduled celebration notes silent.
      this.output.gain.setTargetAtTime(0, this.context.currentTime, 0.004);
      this.output = null;
      this.lastPlayed.clear();
    }
  }

  // Only one moving contact per gesture. Reusing a filtered loop avoids a
  // stack of short samples when a touchscreen reports many points at once.
  startStroke(name, now) {
    const ctx = this.context;
    const grain = ctx.createBufferSource();
    grain.buffer = this.noise;
    grain.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = .85;
    const pulse = ctx.createOscillator();
    const depth = ctx.createGain();
    const texture = ctx.createGain();
    const volume = ctx.createGain();
    depth.gain.value = textures[name][1];
    volume.gain.value = 0;
    pulse.connect(depth).connect(texture.gain);
    grain.connect(band).connect(texture).connect(volume).connect(this.output);
    const sources = [grain, pulse];
    grain.start(now, Math.random() * this.noise.duration);
    pulse.start(now);
    let motor;
    if (name === 'vacuum') {
      motor = ctx.createOscillator();
      const hum = ctx.createGain();
      hum.gain.value = .15;
      motor.frequency.value = 135;
      motor.connect(hum).connect(volume);
      motor.start(now);
      sources.push(motor);
    }
    return { name, sources, band, pulse, volume, motor };
  }

  stroke(name, speed, material) {
    if (!this.enabled || !textures[name] || !(speed > 0)) {
      this.stopStroke();
      return;
    }
    if (!this.output) this.unlock();
    if (!this.output) return;
    const now = this.context.currentTime;
    if (this.contact?.name !== name || this.contact.until <= now) {
      this.stopStroke();
      this.contact = this.startStroke(name, now);
    }
    const voice = this.contact;
    const [high, low, , level] = strokes[name];
    const strength = Math.sqrt(Math.min(1, speed));
    const surface = materials[material] ?? 1;
    const freq = (.62 * high + .38 * low) * surface * (.82 + .33 * strength);
    voice.band.frequency.setTargetAtTime(freq, now, .018);
    voice.pulse.frequency.setTargetAtTime(textures[name][0] * (.42 + strength), now, .027);
    voice.motor?.frequency.setTargetAtTime(133 + 35 * strength, now, .04);
    const gain = voice.volume.gain;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(level * (.29 + .78 * strength), now, .014);
    // Re-arm a release on the audio clock. It works even if pointerup is lost
    // or animation frames stall while a tab goes into the background.
    gain.setTargetAtTime(0, now + .085, .027);
    voice.until = now + .31;
    for (const source of voice.sources) source.stop(voice.until);
  }

  stopStroke() {
    if (!this.contact) return;
    const voice = this.contact;
    this.contact = null;
    const now = this.context.currentTime;
    if (now >= voice.until) return;
    voice.volume.gain.cancelScheduledValues(now);
    voice.volume.gain.setTargetAtTime(0, now, .016);
    for (const source of voice.sources) source.stop(now + .12);
  }

  play(name, intensity = 1) {
    if (!this.enabled || !(intensity > 0)) return;
    if (!this.output) this.unlock();
    if (!this.output) return;
    const ctx = this.context;
    const now = ctx.currentTime;
    const stroke = strokes[name];
    const melody = melodies[name];
    if (melody) this.stopStroke();
    const gap = melody ? .2 : stroke ? .12 : .07;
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
      amp.gain.linearRampToValueAtTime(level * volume, start + .009);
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
      source.start(start, Math.random() * (this.noise.duration - length), length);
    };

    if (stroke) {
      friction(...stroke);
      if (name === 'scrape') {
        // The flexible blade catches and releases in short, irregular pulses.
        friction(805, 310, 0.052, 0.30, Math.random() * 0.036);
        if (interval > 0.15) tone(298 * pitch, 182, 0.12, 0.044);
      } else if (name === 'brush') {
        friction(2800, 1300, 0.042, 0.08, 0.036);
      } else if (name === 'spray') {
        // The pump clicks, then a fine mist falls into two tiny droplets.
        tone(440 * pitch, 243, .078, .057);
        friction(2490, 1160, .21, .1, .049);
        tone(652 * pitch, 980, .081, .035, .155);
        tone(835 * pitch, 1200, .07, .023, .216);
      } else if (name === 'duster') {
        friction(850, 1460, .13, .098, .119);
      } else if (name === 'vacuum') {
        tone(205 * pitch, 292, .26, .059);
        tone(552 * pitch, 231, .083, .042, .066);
      } else if (name === 'paint') {
        friction(1210, 510, .14, .12, .024);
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
      case 'tongs':
        // Soft wood handles meet, followed by the rustle of a paper ball.
        tone(790 * pitch, 702, .077, .09);
        tone(1130 * pitch, 968, .068, .04, .021);
        friction(1700, 780, .09, .19, .03);
        friction(1150, 1880, .057, .11, .067);
        break;
      case 'glass':
        // Rubber suction cup releasing, then the pane settling in its frame.
        tone(325 * pitch, 698, .105, .095);
        friction(1080, 435, .071, .125, .053);
        tone(880, 880, .29, .061, .073);
        tone(1320, 1320, .215, .032, .109);
        break;
      case 'knock':
        friction(1420, 440, 0.057, 0.38);
        tone(256 * pitch, 235 * pitch, 0.24, 0.14);
        tone(580 * pitch, 565 * pitch, 0.13, 0.085);
        tone(1085 * pitch, 989, 0.085, 0.041);
        break;
      case 'shatter':
        friction(2700, 1060, 0.13, 0.16);
        [1319, 1760, 1568, 987, 1175].forEach((note, i) => {
          const hz = note * pitch;
          const delay = i * 0.033 + Math.random() * 0.04;
          tone(hz, hz * 0.996, 0.41, 0.052 / (1 + i * 0.36), delay);
          tone(hz * 1.5, hz * 1.5, .13, .007, delay);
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
