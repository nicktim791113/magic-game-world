(() => {
  "use strict";

  // Length and minimum retrigger interval (seconds), peak at unit strength.
  const cues = {
    wash:    [.37, .097, .115],
    peel:    [.33, .151, .143],
    cut:     [.22, .092, .194],
    pluck:   [.19, .087, .169],
    drop:    [.37, .104, .183],
    pour:    [1.19, .77, .176],
    stir:    [.41, .136, .123],
    tap:     [.15, .082, .115],
    pick:    [.18, .105, .125],
    oops:    [.35, .357, .128],
    success: [.46, .355, .091],
    reward:  [1.15, .996, .126]
  };
  const rate = 24000;
  const random = (low, high) => low + (high - low) * Math.random();

  // Render once per variation. A crowded splash still uses just one audio source.
  function synthesize(ctx, name) {
    const [duration, , peak] = cues[name];
    const buffer = ctx.createBuffer(1, Math.ceil(rate * duration), rate);
    const samples = buffer.getChannelData(0);

    // A noise burst through a resonant band. Its attack controls the distance
    // between a gentle rubbing motion and the snap of a single fruit fibre.
    function rustle(start, length, hz, q, amp, attack = .18, sustain = 0) {
      const angle = 2 * Math.PI * hz / rate;
      const alpha = Math.sin(angle) / (2 * q);
      const a = 2 * Math.cos(angle) / (1 + alpha);
      const b = (alpha - 1) / (1 + alpha);
      const weight = Math.sqrt(alpha / (1 + alpha)) * amp;
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      const offset = Math.round(start * rate);
      const n = Math.round(length * rate);
      for (let i = 0; i < n && offset + i < samples.length; i++) {
        const x = Math.random() * 2 - 1;
        const y = weight * (x - x2) + a * y1 + b * y2;
        const t = i / n;
        const e = Math.min(1, t / attack, (1 - t) / (1 - attack - sustain));
        samples[offset + i] += y * e * e;
        x2 = x1; x1 = x; y2 = y1; y1 = y;
      }
    }

    // Short damped resonances. Bubbles rise in pitch as their cavity closes.
    function ring(start, length, hz, amp, rise = 0) {
      const offset = Math.round(start * rate);
      const n = Math.round(length * rate);
      const step = 2 * Math.PI * hz / rate;
      const decay = Math.exp(-5.2 / n);
      const attack = Math.min(42, n * .08);
      let phase = 0;
      for (let i = 0; i < n && offset + i < samples.length; i++) {
        samples[offset + i] += amp * Math.min(1, i / attack, (n - i) / 24) * Math.sin(phase);
        phase += step * (1 + rise * i / n);
        amp *= decay;
      }
    }

    function splash(start, length, base, amp, drops) {
      rustle(start, length, base, 1.3, amp * .47, .19, .4);
      rustle(start, length * .86, base * 2.6, 1.1, amp * .21, .27, .15);
      for (let i = 0; i < drops; i++) {
        const t = random(0, .94);
        const volume = (1 - t * .52) * amp * random(.15, .77);
        const hz = base * random(.55, 3.28);
        const hit = start + length * t;
        ring(hit, random(.015, .059), hz, volume, random(.13, 1.48));
        rustle(hit, .014, hz * 1.22, 2.4, volume * .42);
      }
    }

    function fibres(start, length, n, amp) {
      rustle(start, length, 1180, 1, amp * .51, .35);
      for (let i = 0; i < n; i++) {
        const t = start + length * Math.random();
        rustle(t, random(.004, .024), random(830, 3910), 1.36, amp * random(.25, 1.05));
      }
    }

    function knock(start, hz, amp) {
      rustle(start, .036, 870, .95, amp * .76, .065);
      ring(start, .126, hz, amp, -.1);
      ring(start, .084, hz * 2.46, amp * .57);
      ring(start, .045, hz * 4.17, amp * .31);
    }

    function mallet(start, hz, amp) {
      rustle(start, .036, 1250, .99, amp * .22);
      ring(start, .417, hz, amp);
      ring(start, .241, hz * 2.003, amp * .21);
      ring(start, .118, hz * 3.96, amp * .097);
    }

    switch (name) {
      case "wash":
        splash(0, .269, random(650, 1050), .6, 48);
        rustle(.013, .192, 2610, .92, .21, .34, .18);
        ring(random(.085, .15), .073, random(438, 735), .48, .94);
        ring(random(.168, .256), .094, random(530, 995), .36, .62);
        break;
      case "peel":
        fibres(0, .072, 11, .82);
        fibres(.059, .126, 17, .54);
        fibres(.149, .09, 8, .51);
        rustle(.017, .259, 451, .87, .44, .48);
        for (let i = 0; i < 7; i++) {
          const time = i * .023 + random(.004, .021);
          ring(time, .025, random(520, 1710), random(.21, .51), -.72);
        }
        rustle(.225, .031, 2690, 1.82, .46);
        ring(.224, .066, random(230, 340), .48, -.34);
        break;
      case "cut": {
        const hit = random(.063, .085);
        fibres(0, hit, 21, .93);
        rustle(.004, hit, 3500, 1.93, .64, .26, .33);
        rustle(.011, hit, 475, .69, .87, .31, .29);
        knock(hit, random(184, 245), 1.88);
        rustle(hit + .012, .089, 1530, 1.4, .42);
        break;
      }
      case "pluck":
        fibres(0, .027, 7, .57);
        ring(.019, .061, random(441, 537), .93, -.51);
        knock(.083, random(330, 470), .37);
        break;
      case "drop":
        splash(0, .228, 634, .69, 26);
        ring(.008, .135, random(176, 248), 1.17, 1.63);
        ring(.081, .091, random(321, 444), .57, .97);
        splash(.167, .12, 1100, .22, 8);
        break;
      case "pour":
        // Delay the stream until the jug tips over the rim.
        knock(.03, 365, .34);
        rustle(.23, .84, 1230, .6, .27, .115, .65);
        for (let i = 0; i < 8; i++) {
          const time = .23 + i * .093;
          splash(time, .181, 460 + i * 56, .59, 30);
          ring(time + random(.012, .055), .092, random(159, 264) + i * 21, .64, .71);
        }
        ring(1.042, .096, 590, .5, 1.7);
        break;
      case "stir":
        splash(0, .304, random(328, 455), .69, 31);
        rustle(.019, .346, 291, .97, .48, .29, .29);
        if (Math.random() < .55) {
          knock(.114, 335, .69);
          ring(.117, .19, 779, .144);
        }
        break;
      case "pick":
        rustle(0, .092, 920, .8, .45, .51);
        ring(.029, .094, random(358, 413), .74, .76);
        break;
      case "tap":
        knock(0, random(330, 375), .91);
        break;
      case "oops":
        knock(0, 303, .86);
        knock(.118, 219, .51);
        break;
      case "success":
        mallet(0, 440, .64);
        mallet(.139, 523.25, .67);
        break;
      case "reward":
        [349.23, 440, 523.25, 698.46].forEach((hz, i) => mallet(i * .139, hz, 1 - i * .084));
        mallet(.695, 523.25, .49);
        break;
    }

    // Two quiet early reflections soften the edges of the small wooden room.
    let max = .0001;
    for (let i = 0; i < samples.length; i++) {
      if (i >= 218) samples[i] += samples[i - 218] * .087;
      if (i >= 527) samples[i] += samples[i - 527] * .054;
      samples[i] *= Math.min(1, (samples.length - i) / 246);
      max = Math.max(max, Math.abs(samples[i]));
    }
    for (let i = 0; i < samples.length; i++) samples[i] *= peak / max;
    return buffer;
  }

  window.KitchenFoley = class KitchenFoley {
    constructor(ctx, out) {
      this.ctx = ctx;
      this.out = out;
      this.bank = new Map();
      this.playing = new Set();
    }

    effect(name, strength = 1) {
      const ctx = this.ctx;
      if (!Object.hasOwn(cues, name) || ctx.state === "closed" || !Number.isFinite(strength)
        || strength <= 0 || this.playing.size >= 6) return;
      if (!this.bank.has(name)) this.bank.set(name, { last: -Infinity, next: 0, sounds: [] });
      const bank = this.bank.get(name);
      const now = ctx.currentTime;
      if (now - bank.last < cues[name][1]) return;
      bank.last = now;
      const musical = name === "reward" || name === "success";
      const index = bank.next++ % (musical || name === "pour" ? 1 : 3);
      bank.sounds[index] ??= synthesize(ctx, name);
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = bank.sounds[index];
      if (!musical) source.playbackRate.value = random(.94, 1.05);
      gain.gain.value = Math.min(1.25, strength) * random(.91, 1);
      source.connect(gain);
      gain.connect(this.out);
      this.playing.add(source);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        this.playing.delete(source);
      };
      source.start();
    }
  };
})();
