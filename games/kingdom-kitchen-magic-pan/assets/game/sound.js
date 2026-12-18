(() => {
  const prefsKey = "kingdomKitchenAudio";
  const musicUrl = "./assets/sounds/sunny_kitchen_prep.mp3";

  function narrationVoice() {
    const voices = window.speechSynthesis.getVoices();
    const taiwan = voices.filter(voice => /^zh[-_](?:Hant[-_])?TW/i.test(voice.lang));
    for (const quality of [/premium/i, /enhanced/i, /mei[-\s]?jia|美佳|台灣|臺灣/i, /google/i]) {
      const match = taiwan.find(voice => quality.test(voice.name));
      if (match) return match;
    }
    return taiwan[0] || voices.find(voice => /^zh[-_](?:HK|Hant)/i.test(voice.lang))
      || voices.find(voice => /^zh([-_]|$)/i.test(voice.lang));
  }

  window.KitchenSound = class KitchenSound {
    constructor() {
      let prefs;
      try {
        prefs = JSON.parse(localStorage.getItem(prefsKey));
      } catch {
        // Private browsing may disable storage.
      }
      this.mute = !!prefs?.mute;
      this.bgmMute = !!prefs?.bgmMute;
      this.lastEffect = new Map();
      this.retryAfter = 0;
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
          this.stopSpeech();
          this.ctx?.suspend().catch(() => {});
        } else if (this.ctx) {
          this.unlock();
        }
      });
    }

    save() {
      try {
        localStorage.setItem(prefsKey, JSON.stringify({ mute: this.mute, bgmMute: this.bgmMute }));
      } catch {
        // Keep the current session's preferences.
      }
    }

    unlock() {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (document.hidden || !AudioContext || (this.mute && this.bgmMute)) return;
      if (!this.ctx) {
        try {
          this.ctx = new AudioContext();
        } catch {
          return;
        }
        this.effects = this.ctx.createGain();
        this.effects.gain.value = this.mute ? 0 : 1;
        this.effects.connect(this.ctx.destination);
        this.music = this.ctx.createGain();
        this.music.gain.value = 0;
        this.music.connect(this.ctx.destination);
      }
      // Safari can interrupt an unlocked context after switching apps.
      if (this.ctx.state !== "running") this.ctx.resume().catch(() => {});
      if (!this.bgmMute && !this.loop && !this.loading && performance.now() >= this.retryAfter) {
        this.startMusic();
      }
    }

    async startMusic() {
      this.loading = true;
      try {
        const response = await fetch(musicUrl);
        if (!response.ok) throw new Error("Music unavailable");
        const buffer = await this.ctx.decodeAudioData(await response.arrayBuffer());
        const loop = this.ctx.createBufferSource();
        loop.buffer = buffer;
        loop.loop = true;
        loop.connect(this.music);
        loop.start();
        this.loop = loop;
        this.setMusicLevel(0.25);
      } catch {
        // Allow a retry after an offline start without fetching on every touch.
        this.retryAfter = performance.now() + 15000;
      } finally {
        this.loading = false;
      }
    }

    setMusicLevel(fade = 0.07) {
      if (!this.loop) return;
      const level = this.bgmMute ? 0 : this.utterance ? 0.075 : 0.23;
      this.music.gain.setTargetAtTime(level, this.ctx.currentTime, fade);
    }

    toggleMute() {
      this.mute = !this.mute;
      this.save();
      if (this.mute) this.stopSpeech();
      else this.unlock();
      if (this.effects) this.effects.gain.setTargetAtTime(this.mute ? 0 : 1, this.ctx.currentTime, 0.01);
    }

    toggleBgm() {
      this.bgmMute = !this.bgmMute;
      this.save();
      if (!this.bgmMute) {
        this.retryAfter = 0;
        this.unlock();
      }
      this.setMusicLevel();
    }

    stopSpeech() {
      if (!this.utterance) return;
      this.utterance = null;
      window.speechSynthesis.cancel();
      this.setMusicLevel();
    }

    speak(text) {
      if (!text || this.mute || document.hidden || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
      if (this.utterance?.text === text && performance.now() - this.lastSpeech < 600) return;
      this.stopSpeech();
      const message = new SpeechSynthesisUtterance(text);
      const voice = narrationVoice();
      if (voice) message.voice = voice;
      message.lang = voice?.lang || "zh-TW";
      message.rate = 0.92;
      message.pitch = 1.08;
      this.utterance = message;
      this.lastSpeech = performance.now();
      message.onstart = () => this.setMusicLevel();
      message.onend = message.onerror = () => {
        if (this.utterance !== message) return;
        this.utterance = null;
        this.setMusicLevel();
      };
      try {
        window.speechSynthesis.speak(message);
      } catch {
        message.onerror();
      }
    }

    effect(name) {
      const ctx = this.ctx;
      if (!ctx || this.mute || document.hidden) return;
      const now = ctx.currentTime;
      const interval = { wash: 0.2, stir: 0.24, pour: 0.35, oops: 0.45 }[name] || 0.06;
      if (now - this.lastEffect.get(name) < interval) return;
      this.lastEffect.set(name, now);

      const play = (source, output, from, to, duration, volume, delay = 0) => {
        const start = now + delay;
        output.frequency.setValueAtTime(from, start);
        output.frequency.exponentialRampToValueAtTime(to, start + duration);
        const envelope = ctx.createGain();
        envelope.gain.setValueAtTime(0, start);
        envelope.gain.linearRampToValueAtTime(volume, start + 0.009);
        envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        output.connect(envelope).connect(this.effects);
        source.start(start);
        source.stop(start + duration);
      };
      const tone = (from, to, duration, volume, delay = 0, type = "sine") => {
        const source = ctx.createOscillator();
        source.type = type;
        play(source, source, from, to, duration, volume, delay);
      };
      // Soft filtered noise adds a short swish underneath each set of bubbles.
      const swish = (from, to, duration) => {
        if (!this.noise) {
          this.noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.5), ctx.sampleRate);
          const samples = this.noise.getChannelData(0);
          for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        }
        const source = ctx.createBufferSource();
        source.buffer = this.noise;
        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        source.connect(filter);
        play(source, filter, from, to, duration, 0.08);
      };
      switch (name) {
        case "tap": tone(660, 790, 0.105, 0.065); break;
        case "pick": tone(410, 950, 0.18, 0.08); break;
        case "cut":
          tone(325, 132, 0.095, 0.11, 0, "triangle");
          tone(790, 490, 0.058, 0.048);
          break;
        case "wash":
          swish(1700, 920, 0.31);
          tone(580, 1130, 0.095, 0.043);
          tone(740, 1350, 0.1, 0.031, 0.07);
          break;
        case "drop":
          tone(180, 550, 0.16, 0.093);
          tone(435, 920, 0.125, 0.037, 0.08);
          break;
        case "pour":
        case "stir": {
          if (name === "pour") swish(750, 1600, 0.5);
          else swish(1150, 480, 0.36);
          const bubbles = name === "pour" ? [210, 340, 250, 390, 290, 470] : [280, 350, 310];
          bubbles.forEach((hz, i) => tone(hz, hz * 2, 0.135, 0.043, i * 0.064));
          break;
        }
        case "success":
        case "reward": {
          const notes = name === "success" ? [523, 784] : [523, 659, 784, 1047];
          notes.forEach((hz, i) => tone(hz, hz, 0.42, 0.085, i * 0.115));
          break;
        }
        case "oops": tone(392, 330, 0.19, 0.046); break;
      }
    }
  };
})();
