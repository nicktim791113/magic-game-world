// A single stereo mix feeds the speakers and (when requested) the capture track.
(() => {
  'use strict';

  // Idle firing frequency, pitch rise at cruise, tyre noise and recorded level trim.
  const ENGINES = {
    'red-sedan': [49, 61, 0.013, 1.0],
    'purple-hatchback': [57, 68, 0.014, 1.35],
    'yellow-taxi': [53, 55, 0.013, 0.95],
    'blue-bus': [31, 36, 0.018, 0.92],
    'orange-van': [43, 49, 0.016, 1.05],
    'tow-truck': [38, 44, 0.017, 0.76],
    'dump-truck': [32, 39, 0.021, 0.72],
    'cement-mixer': [34, 37, 0.019, 0.72],
    'road-roller': [28, 30, 0.022, 0.88],
    'mobile-crane': [29, 32, 0.021, 0.72]
  };
  const MAX_ENGINES = 8;
  const MAX_SHOTS = 64;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const pitch = note => 440 * 2 ** ((note - 69) / 12);
  const slew = (param, value, when, seconds = 0.025) => param.setTargetAtTime(value, when, seconds);

  // Original eight-bar progression: D minor, with a different reply on alternate passes.
  // Each row is the bass root followed by the upper voicing.
  const CHORDS = [
    [38, 53, 57, 60, 64], [34, 53, 57, 62, 65],
    [41, 53, 57, 60, 67], [36, 52, 55, 62, 64],
    [38, 53, 57, 60, 65], [34, 53, 57, 60, 62],
    [43, 53, 58, 62, 69], [33, 52, 55, 61, 64]
  ];
  // [sixteenth, MIDI note, duration in sixteenths]
  const MELODY = [
    [[2, 69, 2], [5, 72, 1], [6, 74, 3], [12, 76, 2], [14, 77, 2]],
    [[0, 74, 5], [8, 72, 2], [11, 69, 3]],
    [[3, 69, 2], [6, 72, 2], [9, 76, 1], [10, 77, 2], [14, 79, 2]],
    [[0, 76, 4], [6, 74, 3], [12, 67, 3]],
    [[2, 65, 2], [5, 69, 1], [6, 72, 3], [10, 74, 4]],
    [[2, 77, 3], [6, 76, 2], [9, 74, 3], [14, 69, 2]],
    [[0, 70, 3], [4, 74, 2], [7, 77, 2], [11, 79, 3]],
    [[0, 76, 4], [6, 73, 2], [10, 69, 4], [15, 73, 1]]
  ];

  class TrafficAudio {
    constructor() {
      this.ctx = null;
      this.sfx = 1;
      this.music = 0.24;
      this.muted = false;
      this.musicMode = 'adaptive';
      this.playing = false;
      this.paused = false;
      this.stage = 0;
      this.danger = 0;
      this.alerted = false;
      this.bpm = 108;
      this.width = 1440;
      this.engines = new Map();
      this.seen = new WeakSet();
      this.samples = new Map();
      this.failures = [];
      this.shots = new Set();
      this.lastCue = new Map();
      this.playCount = 0;
      this.appearances = 0;
      this.lastTag = null;
      this.testTimer = null;
      this.classicOffset = 0;
      this.classicFade = 0;
    }

    gain(output, level = 1) {
      const node = this.ctx.createGain();
      node.gain.value = level;
      node.connect(output);
      return node;
    }

    spatial(output, pan) {
      if (!this.ctx.createStereoPanner) return output;
      const node = this.ctx.createStereoPanner();
      node.pan.value = pan;
      node.connect(output);
      return node;
    }

    unlock() {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      if (!this.ctx) {
        try {
          this.ctx = new Context({ latencyHint: 'interactive' });
          this.buildMix();
        } catch {
          this.ctx?.close().catch(() => {});
          this.ctx = null;
          return;
        }
        this.loadSounds();
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      if (this.musicMode === 'classic') this.loadClassic();
    }

    buildMix() {
      const ctx = this.ctx;
      this.master = this.gain(ctx.destination, this.muted ? 0 : 0.88);
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -12;
      limiter.knee.value = 8;
      limiter.ratio.value = 7;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.19;
      limiter.connect(this.master);
      this.effects = this.gain(limiter, this.sfx);
      this.traffic = this.gain(this.effects, 0);
      this.preview = this.gain(this.effects, 0);
      this.soundtrack = this.gain(limiter, this.music);
      this.band = this.gain(this.soundtrack, 0);
      this.classicBus = this.gain(this.soundtrack, 0);
      this.lead = this.spatial(this.band, -0.15);
      const echo = ctx.createDelay(0.5);
      echo.delayTime.value = 0.36;
      this.lead.connect(echo);
      echo.connect(this.gain(this.spatial(this.band, 0.45), 0.18));
      this.keys = this.spatial(this.band, 0.16);
      // Fixed seed isolates sound generation from traffic randomness.
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const samples = this.noise.getChannelData(0);
      let seed = 9431;
      for (let i = 0; i < samples.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        samples[i] = seed / 2147483648 - 1;
      }
      const harmonics = [0, 1, 0.64, 0.42, 0.26, 0.11, 0.09, 0.04];
      this.motorWave = ctx.createPeriodicWave(new Float32Array(harmonics.length), new Float32Array(harmonics));
    }

    async decode(path) {
      const response = await fetch(path);
      if (!response.ok) throw new Error('Missing traffic audio');
      return this.ctx.decodeAudioData(await response.arrayBuffer());
    }

    loadSounds() {
      for (const type of Object.keys(ENGINES)) {
        this.decode('assets/sounds/' + type + '.wav')
          .then(buffer => this.samples.set(type, buffer))
          .catch(() => this.failures.push(type));
      }
    }

    async loadClassic() {
      if (!this.ctx || this.loadingClassic || this.classic) return;
      this.loadingClassic = true;
      try {
        const buffer = await this.decode('assets/music/toy-car-battle.mp3');
        // Blend the opening into the tail once. The native loop then resumes at
        // the end of the opening, even offline or while animation frames stall.
        const frames = Math.min(30 * buffer.sampleRate, Math.floor(buffer.length / 3));
        for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
          const pcm = buffer.getChannelData(ch);
          for (let i = 0; i < frames; i++) {
            const phase = i / frames * Math.PI / 2;
            const end = pcm.length - frames + i;
            pcm[end] = pcm[end] * Math.cos(phase) + pcm[i] * Math.sin(phase);
          }
        }
        this.classicFade = frames / buffer.sampleRate;
        this.classic = buffer;
        if (this.musicMode === 'classic' && this.playing) this.switchScore();
      } catch {
        this.musicMode = 'adaptive';
        this.classicFailed = true;
      } finally {
        this.loadingClassic = false;
      }
    }

    setMusic(mode) {
      this.musicMode = mode === 'classic' ? 'classic' : 'adaptive';
      if (this.musicMode === 'classic') this.loadClassic();
      if (this.ctx && this.playing) this.switchScore();
    }

    switchScore() {
      const now = this.ctx.currentTime;
      const classic = this.musicMode === 'classic' && !!this.classic;
      slew(this.band.gain, classic ? 0 : 1.12, now, 0.06);
      slew(this.classicBus.gain, classic ? 0.78 : 0, now, 0.06);
      if (classic && !this.track) {
        this.track = this.ctx.createBufferSource();
        this.track.buffer = this.classic;
        this.track.loop = true;
        this.track.loopStart = this.classicFade;
        this.track.connect(this.classicBus);
        this.track.start(now, this.classicOffset);
        this.trackStart = now;
      }
      if (!classic) this.stopClassic();
    }

    stopClassic() {
      if (!this.track) return;
      const now = this.ctx.currentTime;
      this.classicOffset += now - this.trackStart;
      if (this.classicOffset >= this.classic.duration) {
        const period = this.classic.duration - this.classicFade;
        this.classicOffset = this.classicFade + (this.classicOffset - this.classicFade) % period;
      }
      this.track.stop(now + 0.18);
      this.track = null;
    }

    volumes(sfx, music, muted) {
      this.sfx = clamp(sfx, 0, 1);
      this.music = clamp(music, 0, 1);
      this.muted = !!muted;
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      slew(this.effects.gain, this.sfx, now);
      slew(this.soundtrack.gain, this.music, now);
      slew(this.master.gain, this.muted ? 0 : 0.88, now, 0.012);
    }

    start() {
      this.stop();
      this.stage = 0;
      this.danger = 0;
      this.alerted = false;
      this.bpm = 108;
      this.step = 0;
      this.seen = new WeakSet();
      this.appearances = 0;
      this.playCount = 0;
      this.lastCue.clear();
      this.resume();
    }

    resume() {
      this.unlock();
      this.playing = true;
      this.paused = false;
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.nextNote = now + 0.01;
      this.nextMix = now;
      slew(this.traffic.gain, 1, now);
      this.switchScore();
    }

    pause() {
      this.paused = this.playing || this.paused;
      this.playing = false;
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      for (const bus of [this.band, this.classicBus, this.traffic]) slew(bus.gain, 0, now, 0.015);
      this.stopClassic();
      for (const engine of this.engines.values()) this.releaseEngine(engine);
      this.engines.clear();
    }

    stop() {
      this.pause();
      this.paused = false;
      this.classicOffset = 0;
      this.cancelTest();
    }

    // Every short source owns its envelope and lifetime. A hard voice budget
    // also protects the audio thread against long input bursts or fast-forward.
    play(source, output, at, length, volume, attack = 0.006, offset = 0, sustain = 0) {
      if (this.shots.size >= MAX_SHOTS) return;
      const envelope = this.gain(output, 0);
      envelope.gain.setValueAtTime(0, at);
      envelope.gain.linearRampToValueAtTime(volume, at + attack);
      if (sustain) envelope.gain.linearRampToValueAtTime(volume * 0.65, at + length * sustain);
      envelope.gain.exponentialRampToValueAtTime(0.0001, at + length);
      source.connect(envelope);
      this.shots.add(source);
      source.onended = () => {
        source.disconnect();
        envelope.disconnect();
        this.shots.delete(source);
      };
      if (source.buffer) source.start(at, offset);
      else source.start(at);
      source.stop(at + length + 0.01);
      return envelope;
    }

    tone(output, at, hz, duration, level, type = 'sine', end = hz, attack, sustain = 0) {
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(hz, at);
      if (end !== hz) osc.frequency.exponentialRampToValueAtTime(end, at + duration * 0.72);
      this.play(osc, output, at, duration, level, attack, 0, sustain);
    }

    hiss(output, at, hz, duration, level, quality = 0.75, attack) {
      const source = this.ctx.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = hz;
      filter.Q.value = quality;
      filter.connect(output);
      this.play(source, filter, at, duration, level, attack, at % 1.8);
    }

    sample(type, output, preview = false) {
      const buffer = this.samples.get(type);
      const now = this.ctx.currentTime;
      if (!buffer) {
        const [idle, rise] = ENGINES[type];
        this.tone(output, now, idle * 2, 0.8, preview ? 0.15 : 0.043, 'triangle', 2 * (idle + rise), 0.09);
        this.lastTag = 'synth-' + type;
        return;
      }
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      const level = (preview ? 0.88 : 0.15) * ENGINES[type][3];
      const envelope = this.play(source, output, now, buffer.duration, level, 0.04);
      if (!envelope) return;
      envelope.gain.setValueAtTime(level, now + buffer.duration * (preview ? 0.93 : 0.45));
      this.lastTag = 'wav-' + type;
      this.playCount++;
    }

    test() {
      if (this.testTimer !== null) return this.cancelTest();
      this.unlock();
      if (!this.ctx || this.playing || this.paused) return;
      const types = Object.keys(ENGINES);
      slew(this.preview.gain, 1, this.ctx.currentTime);
      const next = () => {
        if (!types.length) return this.cancelTest();
        this.sample(types.shift(), this.preview, true);
        this.testTimer = setTimeout(next, 2200);
      };
      this.testTimer = setTimeout(next, this.samples.size ? 0 : 300);
    }

    cancelTest() {
      if (this.testTimer === null) return;
      clearTimeout(this.testTimer);
      this.testTimer = null;
      slew(this.preview.gain, 0, this.ctx.currentTime, 0.01);
    }

    makeEngine(car) {
      const pan = this.spatial(this.traffic, this.pan(car));
      const level = this.gain(pan, 0);
      const motor = this.ctx.createOscillator();
      motor.setPeriodicWave(this.motorWave);
      const rumble = this.gain(level, 0.04);
      motor.connect(rumble);
      const tyre = this.ctx.createBufferSource();
      tyre.buffer = this.noise;
      tyre.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      const road = this.gain(level, 0.01);
      tyre.connect(filter);
      filter.connect(road);
      motor.start();
      tyre.start(0, (car.id % MAX_ENGINES) * 0.21);
      return { motor, tyre, pan, level, road, rumble, filter, introDeadline: this.ctx.currentTime + 0.26 };
    }

    releaseEngine(engine) {
      const now = this.ctx.currentTime;
      slew(engine.level.gain, 0, now, 0.028);
      engine.motor.stop(now + 0.18);
      engine.tyre.stop(now + 0.18);
    }

    pan(car) {
      return car && Number.isFinite(car.x) ? clamp(car.x / this.width * 2 - 1, -1, 1) * 0.83 : 0;
    }

    mixEngine(car, engine, now, scale) {
      const [idle, rise, road] = ENGINES[car.type];
      const speed = clamp(Math.abs(car.vx) / 310, 0, 1.45);
      const throttle = clamp((car.accel || 0) / 180, -1, 1);
      const side = this.pan(car);
      const moving = !car.parked && !car.stuck;
      // Approach and departure subtly bend the fundamental in opposite directions.
      const doppler = 1 - side * car.dir * speed * 0.07;
      const rpm = idle + (moving ? rise * speed + 7 * throttle : 0);
      const level = scale * (moving ? 1 - side * side * 0.7 : 0.17);
      slew(engine.level.gain, level, now);
      if (engine.pan.pan) slew(engine.pan.pan, side, now);
      slew(engine.motor.frequency, rpm * doppler, now, 0.055);
      slew(engine.rumble.gain, 0.028 + 0.015 * speed + 0.013 * throttle, now);
      slew(engine.filter.frequency, 480 + 720 * speed + (car.braking ? 650 : 0), now);
      slew(engine.road.gain, road * speed * (car.changing || car.braking ? 3 : 1), now);
      if (car.braking && !engine.braking && speed > 0.42) this.cue('brake', car);
      engine.braking = car.braking;
    }

    update(world) {
      if (!this.playing || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      if (now < this.nextMix) return;
      this.nextMix = now + 1 / 40;
      this.stage = world.stage;
      this.danger = clamp(world.danger || 0, 0, 1);
      this.width = world.width;
      // One centred alarm on a rising threat. Hysteresis keeps a yielding pair
      // from repeatedly retriggering the alarm near the threshold.
      if (this.danger < 0.32) this.alerted = false;
      if (this.danger > 0.57 && !this.alerted) {
        this.alerted = true;
        this.cue('danger');
      }
      this.bpm += (108 + this.stage * 7 + this.danger * 5 - this.bpm) * 0.018;
      if (!this.track) {
        if (this.nextNote < now) this.nextNote = now + 0.004;
        while (this.nextNote < now + 0.14) {
          const duration = 15 / this.bpm;
          if (!this.muted && this.music > 0) this.sequence(this.nextNote, duration);
          this.step = (this.step + 1) % 256;
          this.nextNote += duration;
        }
      }
      const visible = world.cars.filter(car => ENGINES[car.type] && car.x >= 0 && car.x <= world.width);
      if (visible.length > MAX_ENGINES) {
        const weight = car => Math.abs(this.pan(car)) + (car.parked || car.stuck ? 1 : 0);
        visible.sort((a, b) => weight(a) - weight(b));
        visible.length = MAX_ENGINES;
      }
      for (const [id, engine] of this.engines) {
        if (visible.some(car => car.id === id)) continue;
        this.releaseEngine(engine);
        this.engines.delete(id);
      }
      const scale = 1 / Math.sqrt(Math.max(1, visible.length / 2));
      for (const car of visible) {
        let engine = this.engines.get(car.id);
        if (!engine) {
          engine = this.makeEngine(car);
          this.engines.set(car.id, engine);
        }
        // Allow the first real WAV a brief decode window before using the
        // synthesized fallback. Resume and engine voice stealing never replay it.
        if (!this.seen.has(car) && (this.samples.has(car.type) || now >= engine.introDeadline)) {
          this.seen.add(car);
          this.appearances++;
          this.sample(car.type, engine.level);
        }
        this.mixEngine(car, engine, now, scale);
      }
    }

    sequence(at, duration) {
      const beat = this.step % 16;
      const bar = Math.floor(this.step / 16) % 8;
      const reply = this.step >= 128;
      const chord = CHORDS[bar];
      const force = this.stage + this.danger;
      if (beat % 8 === 0 || beat === 6 || (force > 1 && beat === 11)) {
        this.tone(this.band, at, 154, 0.29, 0.42, 'sine', 42, 0.002);
      }
      if (beat % 8 === 4 || (force > 2 && bar % 4 === 3 && beat >= 13)) {
        const level = beat >= 13 ? 0.13 : 0.23;
        this.hiss(this.band, at, 2300, 0.21, level);
        this.tone(this.band, at, 204, 0.12, level * 0.6, 'triangle', 160);
      }
      if (beat % 2 === 0 || force > 2.5) {
        this.hiss(this.band, at + (beat % 2 ? 0.012 : 0), 7700, beat === 14 ? 0.26 : 0.076, beat % 4 === 2 ? 0.09 : 0.046);
      }
      if ([0, 3, 6, 8, 11, 14].includes(beat)) {
        const note = chord[0] + (beat === 11 ? 7 : beat === 3 || beat === 14 ? 12 : 0);
        this.tone(this.band, at + 0.008, pitch(note), duration * 2.9, 0.20, 'triangle', pitch(note), 0.016, 0.23);
      }
      if (beat === 0 || beat === 7 || beat === 10 || (force > 1.7 && beat === 13)) {
        const length = duration * (beat === 0 ? 7 : 3);
        for (const [index, note] of chord.slice(1).entries()) {
          const hz = pitch(note);
          this.tone(this.keys, at + index * 0.009, hz, length, 0.048, 'triangle', hz, 0.012, 0.2);
          if (beat === 0 && index % 2 === 0) {
            // Slow, slightly detuned sustained notes behind the syncopated keys.
            this.tone(this.keys, at, hz * 1.003, duration * 17, 0.027, 'sine', hz * 0.999, 0.28, 0.76);
          }
        }
      }
      const motif = MELODY[bar].find(row => row[0] === beat);
      if (motif && (reply || bar % 4 !== 3)) {
        const note = motif[1] + (reply && beat >= 10 && bar % 2 ? -12 : 0);
        const hz = pitch(note);
        this.tone(this.lead, at, hz, duration * (motif[2] + 1), 0.11, 'triangle', hz, 0.018, 0.33);
        this.tone(this.lead, at, hz * 2.003, 0.17, 0.032);
      }
      if (force > 1.2 && beat % 2 === 1) {
        const note = chord[1 + (Math.floor(beat / 2) + bar) % 4] + 12;
        this.tone(this.keys, at, pitch(note), 0.19, 0.022 + 0.013 * this.danger);
      }
    }

    cue(event, car = null, strength = 1) {
      if (!this.ctx || this.muted || this.sfx === 0) return;
      const now = this.ctx.currentTime;
      const minimum = event === 'brake' ? 0.5 : event === 'warning' ? 0.24 : 0.045;
      if (now - (this.lastCue.get(event) ?? -Infinity) < minimum) return;
      this.lastCue.set(event, now);
      const output = this.spatial(this.effects, this.pan(car));
      const note = (hz, length, level, delay = 0, end = hz, wave = 'sine') =>
        this.tone(output, now + delay, hz, length, level, wave, end);
      const noise = (hz, length, level, q, attack) =>
        this.hiss(output, now, hz, length, level, q, attack);
      switch (event) {
        case 'click':
          note(640, 0.08, 0.072, 0, 845);
          break;
        case 'swipe':
          noise(1780, 0.29, 0.13, 1.7, 0.05);
          note(420, 0.16, 0.04, 0, 680);
          break;
        case 'brake':
          noise(1840, 0.28, 0.072, 4, 0.045);
          note(860, 0.24, 0.023, 0.01, 510, 'triangle');
          break;
        case 'warning':
          note(587, 0.15, 0.074 * strength);
          if (strength > 0.7) note(740, 0.16, 0.062, 0.09);
          break;
        case 'danger':
          note(554, 0.19, 0.105, 0, 620, 'triangle');
          note(554, 0.19, 0.095, 0.15, 620, 'triangle');
          break;
        case 'near':
          noise(1230, 0.4, 0.22, 0.8, 0.095);
          note(790, 0.27, 0.06, 0.04, 1190);
          break;
        case 'pass':
          noise(820, 0.26, 0.12, 0.7, 0.042);
          note(784, 0.17, 0.059);
          note(strength >= 3 ? 1319 : strength >= 2 ? 1175 : 987, 0.2, 0.04, 0.07);
          break;
        case 'blocked':
        case 'road-barrier':
          note(224, 0.2, 0.13, 0, 106, 'triangle');
          noise(600, 0.15, 0.11);
          break;
        case 'oil-slick':
          note(160, 0.34, 0.11, 0, 650, 'triangle');
          noise(2300, 0.35, 0.085);
          break;
        case 'banana-peel':
          note(1100, 0.26, 0.078, 0, 270);
          noise(2050, 0.28, 0.18, 3);
          break;
        case 'trash-bag':
          noise(520, 0.35, 0.31);
          note(121, 0.24, 0.14, 0, 62);
          break;
        case 'crash': {
          const force = clamp(strength, 0.35, 1.3);
          note(158, 0.84, 0.46 * force, 0, 36, 'triangle');
          noise(420, 0.96, 0.74 * force);
          noise(3100, 0.32, 0.43 * force);
          for (const [i, hz] of [975, 1490, 840, 680].entries()) {
            note(hz, 0.23, 0.08 * force, i * 0.067, hz * 0.82, 'triangle');
          }
          break;
        }
        case 'stage':
        case 'rescue':
        case 'clear':
        case 'manual': {
          const notes = { stage: [62, 65, 69, 72, 74], rescue: [69, 76, 81], clear: [76, 81], manual: [69, 65, 62] };
          notes[event].forEach((midi, i) => note(pitch(midi), 0.33, 0.104, i * 0.078, pitch(midi), 'triangle'));
          break;
        }
      }
    }

    recordingStream() {
      if (!this.ctx?.createMediaStreamDestination) return null;
      if (!this.capture?.stream.active) {
        if (this.capture) this.master.disconnect(this.capture);
        this.capture = this.ctx.createMediaStreamDestination();
        this.master.connect(this.capture);
      }
      return this.capture.stream;
    }

    diagnostics() {
      return {
        state: this.ctx?.state || 'unavailable',
        playing: this.playing, paused: this.paused, muted: this.muted,
        sfx: this.sfx, music: this.music, musicMode: this.musicMode,
        bpm: Math.round(this.bpm), danger: this.danger, stage: this.stage,
        engines: this.engines.size, voices: this.shots.size, testing: this.testTimer !== null,
        vehicleSoundBuffersLoaded: this.samples.size,
        vehicleSoundLoadFailures: this.failures,
        vehicleSoundAssetPlayCount: this.playCount, vehicleAppearanceSoundCount: this.appearances,
        lastVehicleSoundTag: this.lastTag, classicLoaded: !!this.classic,
        classicCrossfadeSeconds: this.classicFade, classicFailed: !!this.classicFailed
      };
    }
  }

  window.TrafficAudio = TrafficAudio;
})();
