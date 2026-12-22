/* ==========================================================================
   DOOM'S ARENA — procedural Web Audio SFX
   No audio files. Every sound is built from oscillators and noise buffers.
   Audio is unlocked on the first pointer or key press.
   ========================================================================== */

export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.hum = null;
    this.lastShot = 0;
    this.lastPickup = 0;
    // Procedural music pulse state.
    this.musicTimer = null;
    this.musicStep = 0;
    this.musicBoss = 0;
    this.musicWantOn = false;
    this.musicWantBoss = false;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch (err) {
        return;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.62;
      this.master.connect(this.ctx.destination);

      const len = Math.floor(this.ctx.sampleRate * 1.2);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  get ready() {
    return !!(this.ctx && this.ctx.state === 'running');
  }

  setMuted(muted) {
    this.muted = !!muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.62, this.ctx.currentTime, 0.02);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _tone({ freq = 440, endFreq = freq, type = 'sine', dur = 0.15, gain = 0.2, delay = 0, attack = 0.005 }) {
    if (!this.ready) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    } catch (err) { /* ignore audio scheduling errors */ }
  }

  _noise({ dur = 0.2, gain = 0.15, type = 'bandpass', freq = 1000, endFreq = freq, q = 1, delay = 0 }) {
    if (!this.ready || !this.noiseBuffer) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.setValueAtTime(Math.max(30, freq), t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t0 + dur);
      filter.Q.value = q;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      src.start(t0);
      src.stop(t0 + dur + 0.03);
    } catch (err) { /* ignore audio scheduling errors */ }
  }

  // --- Player ------------------------------------------------------------

  playShoot() {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    if (now - this.lastShot < 0.045) return;
    this.lastShot = now;
    const base = 700 + Math.random() * 160;
    this._tone({ freq: base, endFreq: 240, type: 'square', dur: 0.085, gain: 0.055 });
    this._tone({ freq: base * 1.6, endFreq: 520, type: 'sawtooth', dur: 0.07, gain: 0.035 });
    this._noise({ dur: 0.05, gain: 0.04, type: 'highpass', freq: 2200, endFreq: 3600 });
  }

  playDash() {
    this._noise({ dur: 0.24, gain: 0.16, type: 'bandpass', freq: 380, endFreq: 2400, q: 0.8 });
    this._tone({ freq: 150, endFreq: 62, type: 'triangle', dur: 0.22, gain: 0.18 });
    this._tone({ freq: 820, endFreq: 1240, type: 'sine', dur: 0.16, gain: 0.05 });
  }

  playHurt() {
    this._noise({ dur: 0.16, gain: 0.16, type: 'bandpass', freq: 900, endFreq: 220, q: 0.7 });
    this._tone({ freq: 190, endFreq: 72, type: 'sawtooth', dur: 0.2, gain: 0.16 });
  }

  playPickup() {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    if (now - this.lastPickup < 0.055) return;
    this.lastPickup = now;
    const base = 880 + Math.random() * 180;
    this._tone({ freq: base, endFreq: base * 1.5, type: 'triangle', dur: 0.09, gain: 0.04 });
  }

  playLevelUp() {
    [440, 554, 659, 880].forEach((f, i) => {
      this._tone({ freq: f, endFreq: f * 1.01, type: 'triangle', dur: 0.24, gain: 0.11, delay: i * 0.07 });
      this._tone({ freq: f * 2, type: 'sine', dur: 0.2, gain: 0.035, delay: i * 0.07 });
    });
  }

  // --- Kills + impacts ---------------------------------------------------

  playHit() {
    this._noise({ dur: 0.055, gain: 0.07, type: 'bandpass', freq: 1700, endFreq: 700, q: 1.2 });
  }

  playKill() {
    this._tone({ freq: 128, endFreq: 38, type: 'sine', dur: 0.32, gain: 0.34 });
    this._tone({ freq: 64, endFreq: 30, type: 'triangle', dur: 0.36, gain: 0.22 });
    this._noise({ dur: 0.09, gain: 0.2, type: 'bandpass', freq: 1500, endFreq: 260, q: 0.8 });
  }

  playDeflect() {
    this._tone({ freq: 1240, endFreq: 820, type: 'square', dur: 0.06, gain: 0.06 });
    this._noise({ dur: 0.06, gain: 0.07, type: 'highpass', freq: 2600, endFreq: 4200 });
  }

  // --- Siphon hum --------------------------------------------------------

  setSiphonHum(active, progress = 0) {
    if (!this.ctx) {
      if (!active) return;
      this.unlock();
      if (!this.ctx) return;
    }
    if (!this.master) return;
    const now = this.ctx.currentTime;

    if (active && this.ctx.state !== 'running') {
      this.ctx.resume().catch(() => {});
    }

    if (active) {
      if (!this.hum) {
        try {
          const g = this.ctx.createGain();
          g.gain.value = 0.0001;
          g.connect(this.master);
          const o1 = this.ctx.createOscillator();
          const o2 = this.ctx.createOscillator();
          const o3 = this.ctx.createOscillator();
          const f = this.ctx.createBiquadFilter();
          f.type = 'lowpass';
          f.frequency.value = 1400;
          f.Q.value = 3;
          o1.type = 'sawtooth';
          o2.type = 'sine';
          o3.type = 'square';
          o1.frequency.value = 58;
          o2.frequency.value = 87;
          o3.frequency.value = 464;
          const g1 = this.ctx.createGain(); g1.gain.value = 0.35;
          const g2 = this.ctx.createGain(); g2.gain.value = 0.5;
          const g3 = this.ctx.createGain(); g3.gain.value = 0.12;
          o1.connect(g1); g1.connect(f);
          o2.connect(g2); g2.connect(f);
          o3.connect(g3); g3.connect(f);
          f.connect(g);
          o1.start(); o2.start(); o3.start();
          this.hum = { g, o1, o2, o3, f, releasing: false };
        } catch (err) {
          this.hum = null;
          return;
        }
      }
      const h = this.hum;
      h.releasing = false;
      const k = Math.max(0, Math.min(1, progress));
      h.g.gain.setTargetAtTime(0.11, now, 0.05);
      h.o1.frequency.setTargetAtTime(58 + k * 46, now, 0.05);
      h.o2.frequency.setTargetAtTime(87 + k * 70, now, 0.05);
      h.o3.frequency.setTargetAtTime(464 + k * 260, now, 0.05);
      h.f.frequency.setTargetAtTime(1100 + k * 1800, now, 0.05);
    } else if (this.hum) {
      const h = this.hum;
      h.releasing = true;
      h.g.gain.setTargetAtTime(0.0001, now, 0.035);
      clearTimeout(h.stopTimer);
      h.stopTimer = setTimeout(() => {
        if (!this.hum || !this.hum.releasing) return;
        try {
          h.o1.stop(); h.o2.stop(); h.o3.stop();
          h.g.disconnect(); h.f.disconnect();
        } catch (err) { /* already stopped */ }
        this.hum = null;
      }, 180);
    }
  }

  // --- Steal + ultimate chords ------------------------------------------

  _chord(freqs, { type = 'sawtooth', dur = 1.0, gain = 0.1, delay = 0 } = {}) {
    freqs.forEach((f, i) => {
      this._tone({ freq: f, endFreq: f * 0.985, type, dur, gain: gain / Math.sqrt(freqs.length), delay: delay + i * 0.012, attack: 0.02 });
      this._tone({ freq: f * 2, type: 'sine', dur: dur * 0.72, gain: gain * 0.32, delay });
    });
  }

  playSteal() {
    this._tone({ freq: 142, endFreq: 34, type: 'sine', dur: 0.62, gain: 0.46 });
    this._tone({ freq: 70, endFreq: 26, type: 'triangle', dur: 0.75, gain: 0.3 });
    this._chord([110, 164.8, 220, 329.6, 659.3], { type: 'sawtooth', dur: 1.15, gain: 0.15, delay: 0.04 });
    this._chord([880, 1318.5], { type: 'triangle', dur: 0.85, gain: 0.1, delay: 0.1 });
    this._noise({ dur: 0.75, gain: 0.12, type: 'bandpass', freq: 3500, endFreq: 300, q: 0.7 });
    this._tone({ freq: 1320, endFreq: 2640, type: 'square', dur: 0.45, gain: 0.045, delay: 0.05 });
  }

  playUltimate(power) {
    const roots = { spider: 220, strange: 246.9, thor: 196, wanda: 174.6, reed: 207.7, mordo: 233.1, wong: 185, cap: 261.6, ironman: 277.2 };
    const root = roots[power && power.heroId] || 196;
    this._tone({ freq: 130, endFreq: 36, type: 'sine', dur: 0.55, gain: 0.4 });
    this._chord([root, root * 1.5, root * 2, root * 3], { type: 'sawtooth', dur: 0.95, gain: 0.16, delay: 0.03 });
    this._chord([root * 4, root * 6], { type: 'triangle', dur: 0.7, gain: 0.08, delay: 0.08 });
    this._noise({ dur: 0.5, gain: 0.12, type: 'bandpass', freq: 500, endFreq: 3000, q: 0.6 });
  }

  playWave() {
    [196, 246.9, 293.7, 392].forEach((f, i) => {
      this._tone({ freq: f, type: 'sawtooth', dur: 0.45, gain: 0.055, delay: i * 0.09 });
    });
    this._tone({ freq: 98, endFreq: 60, type: 'sine', dur: 0.35, gain: 0.22 });
  }

  playGameOver() {
    this._tone({ freq: 130, endFreq: 30, type: 'sine', dur: 1.1, gain: 0.4 });
    [293.7, 261.6, 220, 164.8, 110].forEach((f, i) => {
      this._tone({ freq: f, type: 'sawtooth', dur: 0.6, gain: 0.09, delay: i * 0.16 });
    });
    this._noise({ dur: 0.8, gain: 0.1, type: 'lowpass', freq: 700, endFreq: 120 });
  }

  // --- Enemy attacks -----------------------------------------------------

  playWeb() {
    this._noise({ dur: 0.11, gain: 0.07, type: 'bandpass', freq: 2600, endFreq: 480, q: 1.6 });
    this._tone({ freq: 460, endFreq: 190, type: 'triangle', dur: 0.1, gain: 0.05 });
  }

  playBeamCharge() {
    this._tone({ freq: 240, endFreq: 880, type: 'sawtooth', dur: 0.8, gain: 0.055, attack: 0.05 });
    this._tone({ freq: 480, endFreq: 1760, type: 'sine', dur: 0.8, gain: 0.04, attack: 0.05 });
  }

  playBeamFire() {
    this._noise({ dur: 0.3, gain: 0.16, type: 'bandpass', freq: 1400, endFreq: 3200, q: 1 });
    this._tone({ freq: 920, endFreq: 280, type: 'sawtooth', dur: 0.28, gain: 0.12 });
    this._tone({ freq: 1840, endFreq: 560, type: 'square', dur: 0.22, gain: 0.04 });
  }

  playThunder() {
    this._noise({ dur: 0.55, gain: 0.3, type: 'lowpass', freq: 1800, endFreq: 110, q: 0.8 });
    this._noise({ dur: 0.13, gain: 0.2, type: 'highpass', freq: 2400, endFreq: 900 });
    this._tone({ freq: 96, endFreq: 30, type: 'sine', dur: 0.55, gain: 0.38 });
    this._tone({ freq: 300, endFreq: 74, type: 'sawtooth', dur: 0.25, gain: 0.1 });
  }

  playOrb() {
    this._tone({ freq: 280, endFreq: 130, type: 'triangle', dur: 0.3, gain: 0.08 });
    this._noise({ dur: 0.25, gain: 0.05, type: 'bandpass', freq: 500, endFreq: 260, q: 2 });
  }

  playLunge() {
    this._noise({ dur: 0.22, gain: 0.16, type: 'bandpass', freq: 300, endFreq: 1900, q: 0.8 });
    this._tone({ freq: 170, endFreq: 72, type: 'sawtooth', dur: 0.2, gain: 0.14 });
  }

  playShieldClang(scale = 1) {
    this._tone({ freq: 1480, endFreq: 980, type: 'square', dur: 0.07, gain: 0.075 * scale });
    this._tone({ freq: 2220, endFreq: 1660, type: 'triangle', dur: 0.16, gain: 0.08 * scale });
    this._tone({ freq: 740, endFreq: 520, type: 'sine', dur: 0.2, gain: 0.09 * scale });
    this._noise({ dur: 0.08, gain: 0.09 * scale, type: 'highpass', freq: 3400, endFreq: 2200 });
  }

  playRicochet() {
    const f = 1500 + Math.random() * 500;
    this._tone({ freq: f, endFreq: f * 0.55, type: 'triangle', dur: 0.12, gain: 0.07 });
    this._tone({ freq: f * 1.5, endFreq: f * 0.8, type: 'square', dur: 0.06, gain: 0.035 });
    this._noise({ dur: 0.06, gain: 0.06, type: 'highpass', freq: 3000, endFreq: 4800 });
  }

  playUnibeamCharge() {
    this._tone({ freq: 110, endFreq: 1320, type: 'sawtooth', dur: 0.85, gain: 0.07, attack: 0.1 });
    this._tone({ freq: 220, endFreq: 2640, type: 'sine', dur: 0.85, gain: 0.05, attack: 0.1 });
    this._noise({ dur: 0.85, gain: 0.035, type: 'highpass', freq: 1400, endFreq: 5200 });
  }

  playUnibeamBlast() {
    this._noise({ dur: 0.55, gain: 0.24, type: 'bandpass', freq: 2600, endFreq: 480, q: 0.8 });
    this._tone({ freq: 1320, endFreq: 180, type: 'sawtooth', dur: 0.55, gain: 0.14 });
    this._tone({ freq: 660, endFreq: 90, type: 'square', dur: 0.5, gain: 0.07 });
    this._tone({ freq: 84, endFreq: 34, type: 'sine', dur: 0.6, gain: 0.34 });
  }

  playWardChime() {
    [523.25, 659.25, 783.99].forEach((f, i) => {
      this._tone({ freq: f, endFreq: f * 1.004, type: 'triangle', dur: 0.34, gain: 0.06, delay: i * 0.05 });
      this._tone({ freq: f * 2, type: 'sine', dur: 0.26, gain: 0.022, delay: i * 0.05 });
    });
    this._noise({ dur: 0.3, gain: 0.03, type: 'bandpass', freq: 2800, endFreq: 4200, q: 2 });
  }

  playLatverianBlast() {
    this._tone({ freq: 92, endFreq: 26, type: 'sine', dur: 0.75, gain: 0.5 });
    this._tone({ freq: 46, endFreq: 22, type: 'triangle', dur: 0.85, gain: 0.32 });
    this._chord([110, 164.8, 220, 329.6], { type: 'sawtooth', dur: 0.7, gain: 0.14, delay: 0.02 });
    this._chord([659.3, 987.8], { type: 'triangle', dur: 0.6, gain: 0.07, delay: 0.06 });
    this._noise({ dur: 0.65, gain: 0.18, type: 'bandpass', freq: 240, endFreq: 2200, q: 0.7 });
    this._tone({ freq: 440, endFreq: 1320, type: 'square', dur: 0.32, gain: 0.04, delay: 0.04 });
  }

  playMissile() {
    this._noise({ dur: 0.3, gain: 0.12, type: 'bandpass', freq: 900, endFreq: 2400, q: 1.2 });
    this._tone({ freq: 300, endFreq: 90, type: 'sawtooth', dur: 0.3, gain: 0.07 });
  }

  // --- Procedural music: combat pulse + smooth Boss Tension layer --------

  /** Called every frame from main. Normal pulse ↔ deeper, faster Boss Tension. */
  setMusicState({ playing = false, boss = false } = {}) {
    this.musicWantOn = !!playing;
    this.musicWantBoss = !!boss;
    if (!this.ctx) return;
    if (!this.musicTimer) {
      this.musicTimer = setInterval(() => this._musicStep(), 145);
      this.musicStep = 0;
    }
  }

  _musicStep() {
    if (!this.ready || this.muted || !this.musicWantOn) return;
    this.musicBoss += ((this.musicWantBoss ? 1 : 0) - this.musicBoss) * 0.16;
    if (this.musicBoss < 0.01) this.musicBoss = 0;
    const step = this.musicStep = (this.musicStep + 1) % 16;
    const boss = this.musicBoss;
    const roots = [73.42, 73.42, 87.31, 65.41];
    const root = roots[Math.floor(step / 4) % roots.length];
    // Normal layer: soft eighth-note dark-synth pulse.
    if (step % 2 === 0) {
      this._tone({ freq: root, endFreq: root * 0.98, type: 'triangle', dur: 0.16, gain: 0.05 });
      this._tone({ freq: root * 2, type: 'sine', dur: 0.09, gain: 0.018 });
    }
    if (step % 4 === 2) this._noise({ dur: 0.035, gain: 0.022 * (1 + boss), type: 'highpass', freq: 5200, endFreq: 3200 });
    if (step === 0 || step === 6) this._tone({ freq: root * 3, type: 'sawtooth', dur: 0.22, gain: 0.014, attack: 0.03 });
    // Boss Tension layer: deeper bass + faster percussion, faded by musicBoss.
    if (boss > 0.05) {
      this._tone({ freq: root * 0.5, endFreq: root * 0.48, type: 'sawtooth', dur: 0.2, gain: 0.075 * boss });
      this._tone({ freq: 58, endFreq: 30, type: 'sine', dur: 0.14, gain: 0.26 * boss });
      if (step % 2 === 1) this._tone({ freq: 58, endFreq: 34, type: 'sine', dur: 0.1, gain: 0.14 * boss });
      if (step % 4 === 0) this._noise({ dur: 0.07, gain: 0.06 * boss, type: 'bandpass', freq: 1500, endFreq: 400, q: 0.9 });
      if (step === 8) this._chord([root * 1.5, root * 2.12, root * 3], { type: 'sawtooth', dur: 0.32, gain: 0.03 * boss });
    }
  }

  // --- Meta / hub --------------------------------------------------------

  /** Bright shop chime when an Armory upgrade is bought. */
  playPurchase() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this._tone({ freq: f, endFreq: f * 1.01, type: 'triangle', dur: 0.22, gain: 0.1, delay: i * 0.05 });
      this._tone({ freq: f * 2, type: 'sine', dur: 0.18, gain: 0.03, delay: i * 0.05 });
    });
    this._noise({ dur: 0.28, gain: 0.04, type: 'highpass', freq: 3000, endFreq: 5200 });
  }

  /** Rising triumph chord when a stage is cleared. */
  playVictory() {
    this._tone({ freq: 98, endFreq: 65.4, type: 'sine', dur: 0.6, gain: 0.3 });
    [261.6, 329.6, 392, 523.25, 659.3, 784].forEach((f, i) => {
      this._tone({ freq: f, endFreq: f * 1.004, type: 'sawtooth', dur: 0.5, gain: 0.07, delay: i * 0.085, attack: 0.015 });
      this._tone({ freq: f * 2, type: 'triangle', dur: 0.4, gain: 0.035, delay: i * 0.085 });
    });
    this._chord([523.25, 659.3, 784, 1046.5], { type: 'triangle', dur: 1.2, gain: 0.09, delay: 0.62 });
  }
}
