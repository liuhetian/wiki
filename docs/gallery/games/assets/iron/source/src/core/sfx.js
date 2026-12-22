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
      this.master.connect(this.ctx.destination);
      // sounds of the iron itself come from where it is, left or right
      this.side = this.ctx.createStereoPanner?.() ?? this.ctx.createGain();
      this.side.connect(this.master);
      const n = this.ctx.sampleRate * 2;
      this.noiseBuf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      for (const l of this.loops) l._start();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.value = on ? 0.5 : 0;
  }

  /** A short tick in the hand on phones; only after a real touch. */
  buzz(ms) { if (navigator.userActivation?.hasBeenActive && matchMedia('(pointer: coarse)').matches) navigator.vibrate?.(ms); }

  /** Silence everything while the page is in the background. */
  sleep(hidden) { if (this.ctx) { if (hidden) this.ctx.suspend(); else this.ctx.resume(); } }

  ok() { return this.ctx && this.enabled && this.ctx.state === 'running'; }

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
  noise({ dur = 0.2, freq = 1800, q = 1, vol = 0.2, type = 'bandpass', slide = 1, delay = 0, out = this.master } = {}) {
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
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random());
    s.stop(t + dur + 0.03);
  }

  /** Soft rising pop; calls closer than `gap` seconds are dropped so bursts do not stack. */
  pop(pitch = 1, gap = 0.04) {
    if (!this.ok()) return;
    const t = this.ctx.currentTime;
    if (t - this.lastPop < gap) return;
    this.lastPop = t;
    this.tone((520 + Math.random() * 260) * pitch, { dur: 0.16, slide: 1.9 });
  }

  /** Plucked string (Karplus-Strong), rendered once per pitch and cached. */
  pluck(freq, vol = 0.5, delay = 0) {
    if (!this.ok()) return;
    this.strings ??= new Map();
    let buf = this.strings.get(freq);
    if (!buf) {
      const sr = this.ctx.sampleRate, n = Math.floor(sr * 1.1), N = Math.max(2, Math.round(sr / freq));
      buf = this.ctx.createBuffer(1, n, sr);
      const d = buf.getChannelData(0), ring = new Float32Array(N);
      for (let i = 0; i < N; i++) ring[i] = Math.random() * 2 - 1;
      for (let k = 0; k < 2; k++) for (let i = 0; i < N; i++) ring[i] = (ring[i] + ring[(i + 1) % N]) * 0.5; // soft finger, not a pick
      const keep = 0.994 + Math.min(0.004, freq / 400000);
      for (let i = 0, j = 0; i < n; i++, j = (j + 1) % N) { const k = (j + 1) % N; d[i] = ring[j] * Math.min(1, (n - i) / (sr * 0.2)); ring[j] = (ring[j] * 0.5 + ring[k] * 0.5) * keep; }
      this.strings.set(freq, buf);
    }
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = buf;
    g.gain.value = vol;
    s.connect(g).connect(this.master);
    s.start(t);
  }

  /** Steam: one breath of high hiss. */
  steam(big) {
    this.noise({ dur: big ? 0.75 : 0.38, freq: 6200, q: 0.5, vol: big ? 0.4 : 0.12, type: 'bandpass', slide: 0.62, out: this.side });
    if (big) this.noise({ dur: 0.28, freq: 2600, q: 0.7, vol: 0.16, slide: 0.7, out: this.side });
  }

  /** Where the iron is, -1 left … 1 right. */
  place(x) { if (this.side?.pan) this.side.pan.setTargetAtTime(x, this.ctx.currentTime, 0.05); }

  /** Wooden roller knock. */
  knock(pitch = 1, delay = 0) {
    this.tone(190 * pitch, { dur: 0.13, type: 'triangle', vol: 0.34, slide: 0.55, delay });
    this.noise({ dur: 0.06, freq: 900 * pitch, q: 2.5, vol: 0.26, delay });
  }

  /** Rising arpeggio for "done". */
  chime(notes = [523.25, 659.25, 783.99, 1046.5]) {
    notes.forEach((f, i) => this.tone(f, { dur: 0.6, type: 'triangle', vol: 0.2, delay: i * 0.11 }));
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
        this.g.connect(self.side);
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
}
