// All sound is synthesised wood: short sine partials with a click on top, plus a few special voices.
const PENTA = [0, 2, 4, 7, 9];
const STARTS = [0, -1, 1, -2, 2, -1]; // scale step each climb starts from: one key throughout, shifting like a phrase
const C4 = 261.63;
const LAP = 14; // notes per climb
const LEAD = 0.034;

/** Frequency of the k-th domino in a chain: climb the pentatonic scale, wrap round, start a step off. */
export function noteAt(k) {
  const lap = Math.floor(k / LAP), i = (k % LAP) + STARTS[lap % STARTS.length];
  return C4 * 2 ** ((12 * Math.floor(i / 5) + PENTA[((i % 5) + 5) % 5]) / 12);
}

export class Sfx {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.shift = 0;
    this.log = []; // last notes played, for tests
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.attach(new AC());
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  /** Build the graph on a context (an OfflineAudioContext works too). */
  attach(ctx) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? 0.85 : 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    // a short wooden room: two filtered echoes
    this.send = ctx.createGain(); this.send.gain.value = 0.22;
    for (const [d, g] of [[0.061, 0.5], [0.137, 0.3]]) {
      const dl = ctx.createDelay(0.3), gn = ctx.createGain(), lp = ctx.createBiquadFilter();
      dl.delayTime.value = d; gn.gain.value = g; lp.type = 'lowpass'; lp.frequency.value = 2400;
      this.send.connect(dl).connect(lp).connect(gn).connect(this.master);
    }
    const n = ctx.sampleRate;
    this.noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }

  setEnabled(on) { this.enabled = on; if (this.master) this.master.gain.value = on ? 0.85 : 0; }
  ok() { return this.ctx && this.enabled && (this.ctx.state === 'running' || this.offline); }
  now() { return (this.at ?? this.ctx.currentTime) + this.shift; }

  /**
   * Play fn's sounds as if the event had happened exactly `late` seconds ago, all with the same small
   * latency. Without this, notes would snap to video frames and a run of dominoes would stumble.
   */
  timed(late, fn) { this.shift = Math.max(0, LEAD - late); fn(); this.shift = 0; }

  partial(freq, vol, dur, { type = 'sine', slide = 1, delay = 0, attack = 0.002, send = true } = {}) {
    const t = this.now() + delay, c = this.ctx;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide !== 1) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur * 0.7);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); if (send) g.connect(this.send);
    o.start(t); o.stop(t + dur + 0.02);
  }

  click(freq, vol, dur = 0.03, q = 1.2, delay = 0) {
    const t = this.now() + delay, c = this.ctx;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf;
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random() * 0.9); s.stop(t + dur + 0.01);
  }

  /** A domino set down: dry wooden tock, pitch slightly random. */
  tock() {
    if (!this.ok()) return;
    const f = 620 * (0.88 + Math.random() * 0.26);
    this.partial(f, 0.16, 0.07, { slide: 0.82 });
    this.partial(f * 2.71, 0.05, 0.035);
    this.click(2600, 0.16, 0.018);
  }

  /** The k-th domino of a chain falls: one marimba note. */
  topple(k) {
    const f = noteAt(k);
    this.log.push(f); if (this.log.length > 400) this.log.shift();
    if (!this.ok()) return;
    const accent = k % LAP === 0;
    const v = (accent ? 0.3 : 0.21) * (0.92 + Math.random() * 0.16);
    this.partial(f, v, 0.34);
    this.partial(f * 3.93, v * 0.26, 0.09);
    this.click(1900, 0.14, 0.016);
    if (accent) this.partial(f / 2, 0.22, 0.7, { attack: 0.006 });
  }

  /** Any wooden bump. pitch 1 is about 300 Hz. */
  knock(pitch = 1, vol = 0.5) {
    if (!this.ok()) return;
    const f = 300 * pitch;
    this.partial(f, vol * 0.5, 0.13, { slide: 0.7 });
    this.partial(f * 2.4, vol * 0.18, 0.06);
    this.click(1100 * pitch, vol * 0.45, 0.03);
  }

  /** "Not here": a dull thump, as if knocking on felt. */
  thud() {
    if (!this.ok()) return;
    this.partial(132, 0.42, 0.17, { slide: 0.6, send: false });
    this.partial(205, 0.12, 0.08, { slide: 0.7, send: false });
    this.click(340, 0.3, 0.05, 0.8);
  }

  /** The chain breaks: two hollow notes going down. */
  hollow() {
    if (!this.ok()) return;
    [[392, 0], [262, 0.16]].forEach(([f, d]) => { this.partial(f, 0.24, 0.3, { slide: 0.86, delay: d }); this.partial(f * 2.1, 0.06, 0.1, { delay: d }); this.click(700, 0.16, 0.04, 2, d); });
  }

  bell(v = 1) {
    if (!this.ok()) return;
    for (const [m, a, d] of [[1, 0.3, 1.5], [2.01, 0.15, 0.9], [2.76, 0.12, 0.6], [5.1, 0.05, 0.25]]) this.partial(294 * m, a * v, d);
    this.click(1500, 0.3 * v, 0.03);
  }

  /** Xylophone bar i, 0 = highest step (longest bar, lowest note comes last going down the stairs). */
  bar(i, v = 1) {
    if (!this.ok()) return;
    const scale = [0, 2, 4, 5, 7, 9, 11, 12];
    const f = C4 * 2 * 2 ** (scale[7 - i] / 12);
    this.partial(f, 0.24 * v, 0.6);
    this.partial(f * 3.98, 0.07 * v, 0.14);
    this.click(3000, 0.12 * v, 0.014);
  }

  ding(m = 1) {
    if (!this.ok()) return;
    this.partial(1046.5 * m, 0.16, 0.8); this.partial(1568 * m, 0.09, 0.6, { delay: 0.05 }); this.partial(2093 * m, 0.05, 0.4, { delay: 0.1 });
  }

  /** A doll wakes: one rising slide with a little chirp on top. */
  wake() {
    if (!this.ok()) return;
    this.partial(330, 0.2, 0.42, { slide: 2.4, attack: 0.02 });
    this.partial(662, 0.06, 0.4, { slide: 2.4, attack: 0.03 });
    this.partial(1046, 0.1, 0.2, { delay: 0.38 });
  }
  quack() { if (!this.ok()) return; for (const d of [0, 0.17]) { this.partial(520, 0.07, 0.12, { type: 'sawtooth', slide: 0.66, delay: d, attack: 0.008, send: false }); this.partial(300, 0.1, 0.1, { slide: 0.8, delay: d }); } }
  toot() { if (!this.ok()) return; for (const d of [0, 0.28]) for (const f of [466, 587]) this.partial(f, 0.075, d ? 0.42 : 0.18, { type: 'triangle', delay: d, attack: 0.02 }); }
  ratchet() { if (!this.ok()) return; for (let i = 0; i < 5; i++) this.click(2100 + i * 220, 0.14, 0.02, 3, i * 0.055); }
  whoosh() {
    if (!this.ok()) return;
    const t = this.now(), c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true; f.type = 'bandpass'; f.Q.value = 0.8;
    f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(900, t + 1.2);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.11, t + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    s.connect(f).connect(g).connect(this.master); s.start(t); s.stop(t + 1.7);
  }
  pop(up = 1) { if (!this.ok()) return; this.partial(420 * up, 0.12, 0.12, { slide: 1.8 }); }

  /** Success chord when a chain is complete, climbing. */
  chime() { if (!this.ok()) return; [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { this.partial(f, 0.15, 0.5, { delay: i * 0.085 }); this.partial(f * 3.93, 0.03, 0.12, { delay: i * 0.085 }); }); }

  /** Continuous wooden rumble of something rolling; level 0 stops it. */
  roll(level, freq = 140) {
    if (!this.ctx) return;
    if (!this.rumble) {
      if (!level) return;
      const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noiseBuf; s.loop = true; f.type = 'bandpass'; f.Q.value = 2.2; g.gain.value = 0;
      s.connect(f).connect(g).connect(this.master); s.start();
      this.rumble = { f, g };
    }
    const t = this.ctx.currentTime;
    this.rumble.g.gain.setTargetAtTime(level * 0.5, t, 0.05);
    this.rumble.f.frequency.setTargetAtTime(freq, t, 0.06);
  }
}
