// 本機合成短促的木琴和水滴聲，音高隨疊上的層數變化。
const ScoopAudio = (() => {
  let context;
  let muted = false;
  try { muted = localStorage.getItem('mss_muted') === '1'; } catch {}

  function unlock() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext || muted) return;
    context ??= new AudioContext();
    if (context.state === 'suspended') context.resume().catch(() => {});
  }

  function note(hz, duration, volume, delay = 0, endHz = hz) {
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.frequency.setValueAtTime(hz, start);
    oscillator.frequency.exponentialRampToValueAtTime(endHz, start + duration);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(volume, start + 0.009);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.01);
  }

  function play(name, layers = 0) {
    if (muted || !context) return;
    const pitch = [523, 587, 659, 784, 880, 1047][layers % 6];
    switch (name) {
      case 'start':
        [523, 659, 784].forEach((hz, i) => note(hz, 0.35, 0.12, i * 0.085));
        break;
      case 'drop':
        note(690, 0.22, 0.1, 0, 240);
        break;
      case 'impact':
        note(320, 0.16, 0.19, 0, 100);
        note(150, 0.14, 0.1, 0.03, 220);
        break;
      case 'stack':
      case 'perfect':
        note(pitch, 0.36, 0.14);
        note(pitch * 2, 0.15, 0.04);
        if (name === 'perfect') {
          note(pitch * 1.25, 0.29, 0.09, 0.075);
          note(pitch * 1.5, 0.44, 0.08, 0.15);
        }
        break;
      case 'over':
        [494, 392, 330, 262].forEach((hz, i) => note(hz, 0.42, 0.12, i * 0.11, hz * 0.94));
        break;
    }
  }

  function toggle() {
    muted = !muted;
    try { localStorage.setItem('mss_muted', muted ? '1' : '0'); } catch {}
    unlock();
    if (!muted) play('stack');
  }
  return { unlock, play, toggle, get muted() { return muted; } };
})();
