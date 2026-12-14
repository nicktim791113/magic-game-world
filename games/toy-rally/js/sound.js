let audio, master, noise, motorWave, drive;
let muted = false;
const effects = new Set();

function level(output, volume = 0) {
  const node = audio.createGain();
  node.gain.value = volume;
  node.connect(output);
  return node;
}

function filter(type, frequency, q) {
  const node = audio.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  node.Q.value = q;
  return node;
}

function noiseSource() {
  const node = audio.createBufferSource();
  node.buffer = noise;
  node.loop = true;
  return node;
}

function stopDrive() {
  if (!drive) return;
  const now = audio.currentTime;
  drive.output.gain.setTargetAtTime(0, now, 0.005);
  for (const source of drive.sources) source.stop(now + 0.03);
  drive = null;
}

function silence() {
  stopDrive();
  for (const source of effects) source.stop();
  effects.clear();
}

// Create and resume only from a gesture. Safari can enter the interrupted state
// after an app switch, even if it had already played audio successfully.
export function enableSound() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (muted || !Context) return;
  if (!audio) {
    try {
      audio = new Context();
    } catch {
      return;
    }
    const compressor = audio.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 8;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.12;
    compressor.connect(audio.destination);
    master = level(compressor, 0.75);
    noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    // Unequal firing pulses: strong low harmonics with a quieter mechanical rasp.
    const harmonics = new Float32Array([0, 0.63, 1, 0.36, 0.52, 0.12, 0.25, 0.17, 0.15, 0.09, 0.13]);
    motorWave = audio.createPeriodicWave(new Float32Array(harmonics.length), harmonics);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) silence();
    });
    window.addEventListener('pagehide', silence);
  }
  if (audio.state !== 'running') audio.resume().catch(() => {});
}

export function setMuted(value) {
  muted = value;
  if (!audio) return;
  master.gain.setValueAtTime(muted ? 0 : 0.75, audio.currentTime);
  if (muted) silence();
}

function startDrive(speed) {
  const output = level(master);
  // Keep the continuous mix below the short pickup and lap cues.
  output.gain.setTargetAtTime(0.58, audio.currentTime, 0.025);
  const motor = audio.createOscillator();
  motor.setPeriodicWave(motorWave);
  const gears = audio.createOscillator();
  gears.type = 'triangle';
  const squeal = audio.createOscillator();
  const texture = noiseSource();
  const sources = [motor, gears, squeal, texture];

  function layer(source, tone) {
    const volume = level(output);
    if (tone) source.connect(tone).connect(volume);
    else source.connect(volume);
    return { pitch: tone ? tone.frequency : source.frequency, gain: volume.gain };
  }

  const exhaust = filter('lowpass', 600, 0.5);
  const engine = level(output);
  motor.connect(exhaust).connect(engine);
  const transmission = layer(gears);
  const road = layer(texture, filter('bandpass', 185, 0.8));
  const air = layer(texture, filter('bandpass', 900, 0.65));
  const skid = layer(texture, filter('bandpass', 1400, 3.8));
  const tire = layer(squeal);
  for (const source of sources) source.start();
  return {
    output, sources, engine, exhaust, transmission, road, air, skid, tire,
    pitch: motor.frequency, gear: shifts.filter(threshold => speed > threshold).length,
    shiftTime: -1, speed, lastTime: -1,
  };
}

const ratios = [10.9, 6.8, 4.7, 3.45];
const shifts = [6.5, 12, 18];

export function updateSound(race, braking) {
  if (!audio || muted || document.hidden) return;
  if (!race || race.mode === 'paused') {
    silence();
    return;
  }
  if (race.mode === 'finished') {
    stopDrive();
    return;
  }
  drive ??= startDrive(race.player.speed);
  const now = audio.currentTime;
  const dt = now - drive.lastTime;
  if (dt < 1 / 70) return;
  const speed = race.player.speed;
  const rate = Math.min(1, speed / 23);
  const pull = Math.max(0, Math.min(1, (speed - drive.speed) / (dt * 10)));
  const boost = race.boost > 0 || race.driftBoost > 0;
  const slide = Math.abs(race.driftAngle || 0);
  const charge = race.driftCharge || 0;
  const slip = Math.max(braking ? 0.7 : 0, slide) * Math.min(1, speed / 6);
  drive.lastTime = now;
  drive.speed = speed;

  // Drop revs on each upshift. The lower downshift point prevents chatter.
  if (drive.gear < shifts.length && speed > shifts[drive.gear]) {
    drive.gear++;
    drive.shiftTime = now;
  }
  while (drive.gear && speed < shifts[drive.gear - 1] - 1.3) drive.gear--;
  const cut = now - drive.shiftTime < 0.08;
  const load = braking ? 0 : 0.5 + pull * 0.5;
  const idle = race.mode === 'countdown' ? 8 * Math.max(0, Math.cos(race.countdown * 6.28)) : 0;
  const revs = 39 + idle + speed * ratios[drive.gear] + load * 6 + slide * 10 + (boost ? 11 : 0);
  const flutter = 1 + 0.009 * Math.sin(now * 41) + 0.005 * Math.sin(now * 73);
  const target = (param, value, decay = 0.045) => param.setTargetAtTime(value, now, decay);
  target(drive.pitch, revs * flutter, cut ? 0.025 : 0.055);
  target(drive.exhaust.frequency, 280 + 480 * rate + 440 * load);
  target(drive.engine.gain, (0.062 + rate * 0.096 + load * 0.054) * (cut ? 0.52 : 1), 0.022);
  target(drive.transmission.pitch, revs * 4.08 / flutter);
  target(drive.transmission.gain, rate * (boost ? 0.031 : 0.015));
  target(drive.road.pitch, 120 + speed * 12);
  target(drive.road.gain, 0.24 * Math.sqrt(rate));
  target(drive.air.pitch, 630 + rate * 750);
  target(drive.air.gain, rate * rate * (boost ? 0.16 : 0.1));
  target(drive.skid.pitch, 950 + 1220 * slide + speed * 18);
  target(drive.skid.gain, slip * 0.42, 0.022);
  target(drive.tire.pitch, 410 + 280 * slide + 165 * charge + 12 * speed + 42 * Math.sin(now * 59), 0.014);
  target(drive.tire.gain, slip * (0.016 + 0.013 * charge), 0.025);
}

const melodies = {
  tick: [440], go: [880], star: [880, 1320], lap: [660, 880, 1100],
  select: [740], finish: [523, 659, 784, 1047, 784, 1047],
  turbo: [330, 494, 740], driftReady: [1175, 1568],
};

function play(source, start, duration, volume, tone) {
  const envelope = level(master);
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(volume, start + 0.009);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  if (tone) source.connect(tone).connect(envelope);
  else source.connect(envelope);
  effects.add(source);
  source.onended = () => effects.delete(source);
  source.start(start);
  source.stop(start + duration);
}

function sweep(start, from, to, duration, volume, noisy = false) {
  const source = noisy ? noiseSource() : audio.createOscillator();
  const tone = noisy ? filter('bandpass', from, 1.1) : source;
  if (!noisy) source.type = 'triangle';
  tone.frequency.setValueAtTime(from, start);
  tone.frequency.exponentialRampToValueAtTime(to, start + duration);
  play(source, start, duration, volume, noisy ? tone : null);
}

export function cue(event) {
  if (!audio || muted || document.hidden) return;
  const now = audio.currentTime;
  if (event === 'bump') {
    sweep(now, 219, 57, 0.21, 0.26);
    sweep(now, 2100, 270, 0.14, 0.45, true);
    sweep(now + 0.053, 425, 144, 0.1, 0.09);
  }
  if (event === 'turbo' || event === 'driftBoost') {
    const duration = event === 'turbo' ? 0.76 : 0.45;
    sweep(now, 460, 3900, duration, 0.48, true);
    sweep(now, 155, 630, duration, 0.112);
  }
  const interval = event === 'finish' ? 0.13 : 0.068;
  const duration = event === 'driftReady' ? 0.15 : 0.26;
  melodies[event]?.forEach((pitch, i) => {
    const note = audio.createOscillator();
    note.frequency.value = pitch;
    play(note, now + i * interval, duration, 0.14);
  });
}
