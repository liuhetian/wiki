// Synthesized sound (no audio files): one-shots plus continuous loops whose level follows the action.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.lastPop = 0;
    this.loops = [];
  }

  /** Must be called from a user gesture before anything is audible. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.5 : 0;
      // forty beans a second on top of everything else: keep the sum polite
      const lim = this.ctx.createDynamicsCompressor();
      lim.threshold.value = -14; lim.knee.value = 12; lim.ratio.value = 8; lim.attack.value = 0.004; lim.release.value = 0.18;
      this.master.connect(lim).connect(this.ctx.destination);
      const n = this.ctx.sampleRate * 2;
      this.noiseBuf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      for (const l of this.loops) l._start();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  /** Silence everything while the tab is hidden: the loops would hum on forever. */
  sleep(hidden) { if (this.ctx) hidden ? this.ctx.suspend() : this.ctx.resume(); }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.value = on ? 0.5 : 0;
  }

  ok() { return this.ctx && this.enabled && this.ctx.state === 'running'; }

  /** A tap in the hand on phones that can; browsers complain if nobody has touched the page yet. */
  buzz(ms) { if (this.ok() && navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(ms); }

  /** Short pitched blip. */
  tone(freq, { dur = 0.15, type = 'sine', vol = 0.18, slide = 1, delay = 0 } = {}) {
    if (!this.ok()) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide !== 1) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur * 0.6);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  /** Short filtered noise burst: swish, crunch, puff, splash. */
  noise({ dur = 0.2, freq = 1800, q = 1, vol = 0.2, type = 'bandpass', slide = 1, delay = 0 } = {}) {
    if (!this.ok()) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (slide !== 1) f.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random());
    s.stop(t + dur + 0.03);
  }

  /**
   * Continuous sound. Returns { set(level 0..1, freq?) }; call set every frame, it smooths itself.
   * kind 'noise': filtered noise (spray, scrape, hiss); kind 'osc': oscillator (motor hum).
   */
  loop({ kind = 'noise', freq = 900, q = 0.8, type = 'bandpass', wave = 'sawtooth', vol = 0.25 } = {}) {
    const self = this;
    const l = {
      level: 0, f: freq, g: null, node: null,
      _start() {
        const c = self.ctx;
        this.g = c.createGain();
        this.g.gain.value = 0;
        if (kind === 'noise') {
          const s = c.createBufferSource();
          s.buffer = self.noiseBuf;
          s.loop = true;
          this.node = c.createBiquadFilter();
          this.node.type = type;
          this.node.frequency.value = freq;
          this.node.Q.value = q;
          s.connect(this.node).connect(this.g);
          s.start();
        } else {
          this.node = c.createOscillator();
          this.node.type = wave;
          this.node.frequency.value = freq;
          const lp = c.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = freq * 4;
          this.node.connect(lp).connect(this.g);
          this.node.start();
        }
        this.g.connect(self.master);
      },
      set(level, f) {
        if (!this.g) return;
        const t = self.ctx.currentTime;
        this.g.gain.setTargetAtTime(Math.max(0, level) * vol, t, 0.06);
        if (f) this.node.frequency.setTargetAtTime(f, t, 0.08);
      },
    };
    this.loops.push(l);
    if (this.ctx) l._start();
    return l;
  }

  // ------------------------------------------------------------------ this toy's own sounds
  /** One bean going in. `step` climbs a pentatonic scale while beans keep coming. */
  bean(step, level = 1) {
    if (!this.ok()) return;
    const t = this.ctx.currentTime;
    if (t - (this.lastBean ?? 0) < 0.026) return; // forty a second is already a trill
    this.lastBean = t;
    const n = [0, 2, 4, 7, 9], i = Math.min(12, Math.floor(step)); // two and a half octaves, then it stays up there
    const f = 392 * 2 ** ((n[i % 5] + 12 * Math.floor(i / 5)) / 12);
    this.tone(f * (1 + (Math.random() - 0.5) * 0.012), { dur: 0.055, type: 'triangle', vol: 0.09 * level, slide: 1.22 });
  }

  /** The ring is full: an upward sweep and a hiss out of the back. */
  beat() {
    this.buzz([12, 50, 20]);
    this.tone(220, { dur: 0.5, type: 'triangle', vol: 0.16, slide: 5 });
    this.tone(330, { dur: 0.5, type: 'sine', vol: 0.1, slide: 5, delay: 0.03 });
    this.noise({ dur: 0.75, freq: 900, slide: 5, q: 0.7, vol: 0.17, delay: 0.24 });
    [659, 988, 1319].forEach((f, i) => this.tone(f, { dur: 0.45, vol: 0.06, delay: 0.26 + i * 0.05 }));
  }

  bump(v) {
    const k = Math.min(1, v / 8);
    this.buzz(Math.round(6 + 12 * k));
    this.tone(96, { dur: 0.2, vol: 0.2 + 0.25 * k, slide: 0.45 });
    this.noise({ dur: 0.07, freq: 240, q: 0.8, vol: 0.12 + 0.16 * k, type: 'lowpass' });
  }

  door() {
    this.tone(74, { dur: 1.1, vol: 0.5, slide: 0.55 });
    this.tone(148, { dur: 0.35, vol: 0.14, slide: 0.5 });
    this.noise({ dur: 1.0, freq: 180, slide: 2.2, q: 0.6, vol: 0.12, type: 'lowpass', delay: 0.05 });
    [392, 523, 784].forEach((f, i) => this.tone(f, { dur: 1.0, vol: 0.045, delay: 0.2 + i * 0.12 }));
  }
  shut() { this.tone(110, { dur: 0.18, vol: 0.16, slide: 0.6 }); this.noise({ dur: 0.1, freq: 500, q: 0.7, vol: 0.06, type: 'lowpass' }); }

  /** Saw through two moving formants: "mi-a-ow". */
  meow({ pitch = 1, dur = 0.55, vol = 0.2, delay = 0 } = {}) {
    if (!this.ok()) return;
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sawtooth';
    const f = (k, v) => o.frequency.linearRampToValueAtTime(v * pitch, t + dur * k);
    o.frequency.setValueAtTime(520 * pitch, t);
    f(0.25, 760); f(0.6, 690); f(1, 430);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.18);
    g.gain.setValueAtTime(vol, t + dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [a, b, e, q, k] of [[420, 1000, 520, 5, 1], [2300, 1500, 900, 7, 0.5]]) {
      const bp = c.createBiquadFilter(), gg = c.createGain();
      bp.type = 'bandpass'; bp.Q.value = q; gg.gain.value = k;
      bp.frequency.setValueAtTime(a, t);
      bp.frequency.linearRampToValueAtTime(b, t + dur * 0.4);
      bp.frequency.linearRampToValueAtTime(e, t + dur);
      o.connect(bp).connect(gg).connect(g);
    }
    g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  /** Purr: low noise chopped at about 25 Hz. set(level) like any loop. */
  purrLoop(rate = 25, freq = 130, vol = 0.5) {
    const l = this.loop({ kind: 'noise', freq, q: 1.1, type: 'bandpass', vol });
    const start = l._start, self = this;
    l._start = function () {
      start.call(this);
      const c = self.ctx, lfo = c.createOscillator(), dep = c.createGain(), am = c.createGain();
      lfo.type = 'sawtooth'; lfo.frequency.value = rate; dep.gain.value = 0.5; am.gain.value = 0.5;
      lfo.connect(dep).connect(am.gain);
      this.g.disconnect(); this.g.connect(am).connect(self.master);
      lfo.start();
    };
    if (this.ctx) l._start();
    return l;
  }

  snore(out) { this.noise({ dur: out ? 1.2 : 1.0, freq: out ? 260 : 150, slide: out ? 0.6 : 1.6, q: 2.2, vol: 0.16, type: 'bandpass' }); if (!out) this.tone(58, { dur: 0.9, type: 'sawtooth', vol: 0.035, slide: 1.25 }); }
  bubbles() { for (let i = 0; i < 7; i++) this.tone(340 + Math.random() * 520, { dur: 0.09, vol: 0.07, slide: 2.1, delay: i * 0.07 + Math.random() * 0.05 }); }
  clack(k = 1) { this.noise({ dur: 0.035, freq: 2100, q: 3, vol: 0.09 * k }); this.noise({ dur: 0.035, freq: 1500, q: 3, vol: 0.07 * k, delay: 0.085 }); }
  toot() { for (const f of [622, 784]) this.tone(f, { dur: 0.32, type: 'square', vol: 0.03 }); for (const f of [622, 784]) this.tone(f, { dur: 0.5, type: 'square', vol: 0.03, delay: 0.38 }); }
  beep(up = true) { this.tone(up ? 880 : 1175, { dur: 0.09, type: 'square', vol: 0.035 }); this.tone(up ? 1319 : 880, { dur: 0.12, type: 'square', vol: 0.035, delay: 0.11 }); }
  passing() { this.noise({ dur: 3.4, freq: 320, slide: 2.4, q: 0.6, vol: 0.14, type: 'lowpass' }); this.tone(82, { dur: 3.2, type: 'sawtooth', vol: 0.025, slide: 0.8 }); }
  scuff(v = 1) { this.noise({ dur: 0.13, freq: 620, q: 0.9, vol: 0.08 * v, slide: 0.6 }); }
  scratch() { this.noise({ dur: 0.06, freq: 2600, q: 1.6, vol: 0.09, slide: 0.6 }); }
  creak() { this.tone(210, { dur: 0.4, type: 'sawtooth', vol: 0.02, slide: 1.7 }); }
  ding() { this.tone(1568, { dur: 0.7, vol: 0.07 }); this.tone(2349, { dur: 0.5, vol: 0.03 }); }
  sill(n) { this.buzz(5); this.tone(n === 1 ? 150 : 128, { dur: 0.09, vol: 0.16, slide: 0.6 }); this.noise({ dur: 0.045, freq: n === 1 ? 900 : 700, q: 1.2, vol: 0.12 }); }
  land() { this.tone(140, { dur: 0.12, vol: 0.2, slide: 0.5 }); this.noise({ dur: 0.06, freq: 500, q: 0.7, vol: 0.07, type: 'lowpass' }); }
  spill(n = 10) { for (let i = 0; i < n; i++) this.tone(900 + Math.random() * 1500, { dur: 0.05, type: 'triangle', vol: 0.035, delay: Math.random() * 0.5, slide: 0.8 }); }
}
