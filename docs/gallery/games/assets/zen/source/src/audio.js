// Synthesised sound, sparse and quiet: mostly sand. Adapted from the starter kit's sfx.js.
export class Audio {
  constructor() { this.ctx = null; this.enabled = true; this.muted = false; this.grain = 0; this.bell = 22; }

  /** Call from a user gesture. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = this.ctx = new AC();
      this.master = c.createGain(); this.master.gain.value = this.enabled ? 0.8 : 0; this.master.connect(c.destination);
      // sand is heard from where the rake is
      this.place = c.createStereoPanner(); this.place.connect(this.master);
      const n = c.sampleRate * 2;
      this.buf = c.createBuffer(1, n, c.sampleRate);
      const d = this.buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      // a garden at night: long, dark tail
      const rl = c.sampleRate * 3.4, ir = c.createBuffer(2, rl, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < rl; i++) { lp += (Math.random() * 2 - 1 - lp) * (0.6 - 0.45 * (i / rl)); a[i] = lp * (1 - i / rl) ** 3.2; } }
      this.room = c.createConvolver(); this.room.buffer = ir;
      const wet = c.createGain(); wet.gain.value = 0.5; this.room.connect(wet).connect(this.master);
      this.body = this._loop('bandpass', 900, 0.7, this.place); this.hiss = this._loop('highpass', 4200, 0.4, this.place); this.rough = this._loop('lowpass', 420, 0.6, this.place);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  sleep() { if (this.ctx) { this._set(this.body, 0, 900); this._set(this.hiss, 0, 4200); this._set(this.rough, 0, 420); this.ctx.suspend(); } }
  wake() { if (this.ctx && this.enabled) this.ctx.resume(); }

  setEnabled(on) { this.enabled = on; if (this.master) this.master.gain.setTargetAtTime(on ? 0.8 : 0, this.ctx.currentTime, 0.05); }
  ok() { return this.ctx && this.enabled && !this.muted && this.ctx.state === 'running'; }

  _loop(type, freq, q, out) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.buf; s.loop = true; s.loopStart = Math.random(); f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
    s.connect(f).connect(g).connect(out); s.start(0, Math.random());
    return { f, g };
  }
  _set(l, vol, freq, tc = 0.05) { const t = this.ctx.currentTime; l.g.gain.setTargetAtTime(vol, t, tc); l.f.frequency.setTargetAtTime(freq, t, 0.07); }

  _tone(freq, { dur = 1, vol = 0.1, at = 0.004, delay = 0, slide = 1, type = 'sine', wet = 0, dry = 1, detune = 0 } = {}) {
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.detune.value = detune;
    if (slide !== 1) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur * 0.5);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + at); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); if (dry) { const d = c.createGain(); d.gain.value = dry; g.connect(d).connect(this.master); } if (wet) { const w = c.createGain(); w.gain.value = wet; g.connect(w).connect(this.room); }
    o.start(t); o.stop(t + dur + 0.05);
  }
  _burst({ dur = 0.1, freq = 1000, q = 1, vol = 0.1, type = 'bandpass', slide = 1, at = 0.004, delay = 0, wet = 0, out = this.master } = {}) {
    const c = this.ctx, t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.buf; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t);
    if (slide !== 1) f.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + at); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out); if (wet) { const w = c.createGain(); w.gain.value = wet; g.connect(w).connect(this.room); }
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }

  /**
   * Raked gravel. Slow: single grains ticking past the teeth. Faster: the grains merge into a dry
   * hiss whose level and brightness follow the speed. `rough` 0..1: the teeth are crossing old
   * grooves, every ridge gives a little knock. Silent the moment the rake stands still.
   */
  sand(speed, dt, rough = 0, pan = 0) {
    if (!this.ctx) return;
    const on = this.ok() ? 1 : 0, s = Math.min(1, speed), w = (0.82 + 0.3 * Math.random()) * (1 + 0.9 * rough);
    this.place.pan.setTargetAtTime(Math.max(-0.6, Math.min(0.6, pan)), this.ctx.currentTime, 0.1);
    this._set(this.body, on * 0.17 * s ** 1.4 * w, 750 + 1500 * s - 260 * rough);
    this._set(this.hiss, on * 0.052 * s ** 1.7 * w, 5200 - 1500 * s);
    if (!on || s < 0.015) return;
    this.grain += dt * (14 + 70 * Math.sqrt(s)) * (1 + rough);
    while (this.grain > 1) {
      this.grain -= 1;
      const low = Math.random() < rough * 0.4, f = low ? 620 + Math.random() * 500 : 1400 + Math.random() ** 2 * 4800;
      this._burst({ dur: 0.012 + Math.random() * 0.03, freq: f, q: 2.5, vol: (0.03 + 0.07 * Math.random()) * (0.8 + 0.2 * s), at: 0.002, delay: Math.random() * 0.03, out: this.place });
    }
  }

  /** The board: the same sand, coarser and lower. */
  board(v) { if (this.ctx) this._set(this.rough, this.ok() ? 0.34 * v * (0.85 + 0.3 * Math.random()) : 0, 300 + 520 * v, 0.08); }

  touch() { if (!this.ok()) return; this._tone(112, { dur: 0.16, vol: 0.13, slide: 0.6 }); this._burst({ dur: 0.09, freq: 620, q: 0.8, vol: 0.1, type: 'lowpass' }); }
  lift() { if (!this.ok()) return; this._tone(150, { dur: 0.1, vol: 0.05, slide: 0.75 }); this._burst({ dur: 0.14, freq: 1500, q: 0.7, vol: 0.055, slide: 0.5 }); }
  wood() { if (!this.ok()) return; this._tone(410, { dur: 0.09, vol: 0.06, type: 'triangle', slide: 0.9 }); this._tone(985, { dur: 0.05, vol: 0.03 }); }
  ring(i) { if (!this.ok()) return; this._burst({ dur: 0.42, freq: 2400 - i * 190, q: 1.1, vol: 0.05, at: 0.12 }); }

  /** A wind chime somewhere beyond the wall. */
  chime() {
    if (!this.ok()) return;
    const base = [2093, 2349, 2637, 3136][Math.floor(Math.random() * 4)];
    for (const [k, v, d] of [[1, 0.03, 5], [2.74, 0.011, 3], [5.3, 0.0045, 1.6]]) this._tone(base * k, { dur: d, vol: v, wet: 1.1, dry: 0.5 });
    if (Math.random() < 0.6) this._tone(base * 1.335, { dur: 4, vol: 0.017, wet: 1.1, dry: 0.4, delay: 0.35 + Math.random() * 0.5 });
  }

  /** The stamp: one low solid knock, then a stone chime. */
  seal() {
    if (!this.ok()) return;
    this._tone(92, { dur: 0.5, vol: 0.55, slide: 0.42 }); this._tone(184, { dur: 0.12, vol: 0.16, slide: 0.5 });
    this._burst({ dur: 0.22, freq: 340, q: 0.6, vol: 0.32, type: 'lowpass', wet: 0.3 });
    for (const [k, v, d] of [[1, 0.085, 6.5], [1.004, 0.06, 6.5], [2.71, 0.04, 4], [5.18, 0.018, 2.4], [8.4, 0.006, 1.2]]) this._tone(466.2 * k, { dur: d, vol: v, delay: 0.34, wet: 0.9, dry: 0.75 });
  }
  /** Rising plucks, pentatonic, soft. */
  rise() { if (!this.ok()) return; [293.7, 349.2, 440, 523.3, 587.3, 880].forEach((f, i) => { this._tone(f, { dur: 2.2, vol: 0.06, type: 'triangle', delay: i * 0.19, wet: 0.6 }); this._tone(f * 2, { dur: 0.7, vol: 0.016, delay: i * 0.19 }); }); }
  breeze() { if (!this.ok()) return; this._burst({ dur: 3.6, freq: 480, q: 0.5, vol: 0.06, at: 1.4, slide: 1.7 }); }

  ambient(dt) { this.bell -= dt; if (this.bell <= 0) { this.bell = 40 + Math.random() * 12; this.chime(); } }
}
