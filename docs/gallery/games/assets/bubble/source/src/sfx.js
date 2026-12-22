const rnd = (a, b) => a + (b - a) * Math.random();
const lerp = (a, b, k) => a + (b - a) * k;

/**
 * One burst is a dry crack (filtered noise), the hollow "tock" of the dome and a very short low thump.
 * Every number is drawn again for every bubble. size: 0 small .. 1 big; pan -1..1.
 */
export function popParams(size = 0.5, pan = 0) {
  return {
    size, pan: pan * 0.5,
    vol: rnd(0.5, 1.0) * (Math.random() < 0.12 ? 1.35 : 1), // now and then a loud one
    crackF: lerp(4300, 2000, size) * rnd(0.70, 1.42), crackQ: rnd(0.6, 1.9), crackDur: lerp(0.016, 0.032, size) * rnd(0.7, 1.5),
    tockF: lerp(1250, 640, size) * rnd(0.78, 1.28), tockV: rnd(0.12, 0.5), tockDur: rnd(0.016, 0.036),
    thumpF: lerp(235, 125, size) * rnd(0.8, 1.28), thumpV: lerp(0.22, 0.6, size) * rnd(0.7, 1.15), thumpDur: rnd(0.038, 0.072),
    tail: Math.random() < 0.38 ? rnd(0.010, 0.026) : 0, tailF: rnd(2400, 6800), tailV: rnd(0.12, 0.4),
    grain: Math.random(),
  };
}

/** Synthesized sound. Works on any BaseAudioContext so bursts can also be rendered offline for checks. */
export class Sfx {
  constructor(ctx = null) {
    this.enabled = true;
    this.ctx = null;
    this.log = null; // set to [] to keep the parameters of every burst
    this.rubV = 0;
    if (ctx) this._init(ctx);
  }

  _init(ctx) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? 0.62 : 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.08;
    this.master.connect(comp).connect(ctx.destination);
    const n = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // a short room so the clicks sit on a table instead of inside the head
    const len = Math.floor(ctx.sampleRate * 0.22), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const b = ir.getChannelData(c); for (let i = 0; i < len; i++) b[i] = (Math.random() * 2 - 1) * Math.exp(-i / len * 7) * (i < 60 ? i / 60 : 1); }
    const conv = ctx.createConvolver(); conv.buffer = ir;
    this.room = ctx.createGain(); this.room.gain.value = 0.16;
    this.room.connect(conv).connect(this.master);
  }

  /** Must run inside a user gesture. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this._init(new AC());
      this._startRub();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  setEnabled(on) { this.enabled = on; if (this.master) this.master.gain.setTargetAtTime(on ? 0.62 : 0, this.ctx.currentTime, 0.02); }
  get live() { return this.ctx && this.enabled && this.ctx.state !== 'suspended'; }

  _env(t, peak, attack, dur) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + dur);
    return g;
  }
  _burst(t, out, { f, q = 1, type = 'bandpass', v, dur, attack = 0.0008, slide = 1, off = Math.random() }) {
    const s = this.ctx.createBufferSource(), b = this.ctx.createBiquadFilter(), g = this._env(t, v, attack, dur);
    s.buffer = this.noiseBuf; b.type = type; b.Q.value = q;
    b.frequency.setValueAtTime(f, t); if (slide !== 1) b.frequency.exponentialRampToValueAtTime(f * slide, t + dur);
    s.connect(b).connect(g).connect(out);
    s.start(t, off * 1.8); s.stop(t + dur + attack + 0.02);
  }
  _tone(t, out, { f, v, dur, attack = 0.001, slide = 1, type = 'sine' }) {
    const o = this.ctx.createOscillator(), g = this._env(t, v, attack, dur);
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide !== 1) o.frequency.exponentialRampToValueAtTime(f * slide, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + attack + 0.02);
  }
  _out(pan = 0, wet = 1) {
    const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(this.master); if (wet) p.connect(this.room);
    return p;
  }

  playPop(p, t = this.ctx.currentTime) {
    const o = this._out(p.pan);
    this._burst(t, o, { f: p.crackF, q: p.crackQ, v: p.vol * 2.3, dur: p.crackDur, slide: 0.6, off: p.grain });
    this._burst(t, o, { f: 6500, type: 'highpass', q: 0.5, v: p.vol * 0.7, dur: 0.006, off: 1 - p.grain });
    this._tone(t, o, { f: p.tockF, v: p.vol * p.tockV, dur: p.tockDur, slide: 0.72 });
    this._tone(t, o, { f: p.thumpF, v: p.vol * p.thumpV, dur: p.thumpDur, slide: 0.45, attack: 0.002 });
    if (p.tail) this._burst(t + p.tail, o, { f: p.tailF, q: 1.4, v: p.vol * p.tailV, dur: 0.009 });
  }
  pop(size, pan) {
    const p = popParams(size, pan);
    this.log?.push(p);
    if (this.live) this.playPop(p);
  }
  /** Air squeezed sideways, nothing breaks. */
  puff(size = 0.5, pan = 0) {
    if (!this.live) return;
    const t = this.ctx.currentTime, o = this._out(pan * 0.5), k = rnd(0.85, 1.2);
    this._burst(t, o, { f: lerp(520, 300, size) * k, q: 0.9, type: 'lowpass', v: 1.15, dur: 0.10, attack: 0.008 });
    this._tone(t, o, { f: lerp(150, 95, size) * k, v: 0.5, dur: 0.09, slide: 1.35, attack: 0.006 });
    this._burst(t + 0.09, o, { f: 1500 * k, q: 3, v: 0.05, dur: 0.06, attack: 0.01, slide: 1.4 });
  }
  /** Finger landing on the film: barely there. */
  touch(pan = 0) { if (this.live) this._burst(this.ctx.currentTime, this._out(pan * 0.5, 0), { f: rnd(700, 1100), q: 0.8, v: 0.16, dur: 0.02 }); }
  crinkle(pan = 0) { if (this.live) for (let i = 0; i < 2; i++) this._burst(this.ctx.currentTime + i * rnd(0.01, 0.03), this._out(pan * 0.5, 0), { f: rnd(3000, 7500), q: 1.6, v: rnd(0.12, 0.34), dur: rnd(0.006, 0.016) }); }

  _startRub() {
    const c = this.ctx, s = c.createBufferSource(), a = c.createBiquadFilter(), b = c.createBiquadFilter();
    s.buffer = this.noiseBuf; s.loop = true; a.type = 'bandpass'; a.Q.value = 5; a.frequency.value = 2300; b.type = 'highpass'; b.frequency.value = 900;
    this.rubG = c.createGain(); this.rubG.gain.value = 0; this.rubF = a;
    s.connect(a).connect(b).connect(this.rubG).connect(this.master); s.start();
    // a thread of squeak on top: skin catching on plastic
    this.sq = c.createOscillator(); this.sq.type = 'triangle'; this.sq.frequency.value = 1200; this.sqG = c.createGain(); this.sqG.gain.value = 0;
    this.sq.connect(this.sqG).connect(this.master); this.sq.start();
  }
  /** Finger sliding on plastic; speed 0..1, called every frame, silent at rest. */
  rub(speed) {
    if (!this.rubG) return;
    this.rubV = speed;
    const t = this.ctx.currentTime;
    this.rubG.gain.setTargetAtTime(Math.min(1, speed) * 0.26, t, speed > 0.01 ? 0.04 : 0.025);
    const catchy = Math.max(0, Math.sin(t * 7.1) * Math.sin(t * 17.3 + 1)) ** 2;
    this.sqG.gain.setTargetAtTime(Math.min(1, speed) ** 2 * catchy * 0.016, t, 0.02);
    this.sq.frequency.setTargetAtTime(950 + 700 * Math.min(1, speed) + 160 * Math.sin(t * 31), t, 0.03);
    this.rubF.frequency.setTargetAtTime(1900 + 1500 * Math.min(1, speed) + 300 * Math.sin(t * 23), t, 0.04);
  }

  /** The whole sheet being pulled away. */
  rustle(dur = 1.8) {
    if (!this.live) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 90; i++) {
      const k = Math.random(), v = Math.sin(Math.PI * Math.min(1, k * 1.15)) * rnd(0.15, 1.25);
      this._burst(t + k * dur, this._out(lerp(0.5, -0.6, k), i % 3 === 0 ? 1 : 0), { f: rnd(1500, 8200), q: rnd(0.8, 4), v, dur: rnd(0.008, 0.05) });
    }
    this._burst(t, this._out(0), { f: 2600, q: 0.5, v: 0.42, dur: dur, attack: dur * 0.3, slide: 1.9 });
    this._burst(t + dur * 0.72, this._out(-0.3), { f: 700, q: 0.6, v: 0.5, dur: 0.5, attack: 0.16, slide: 2.6 });
  }
  /** The sheet shivering after a long run: a quick rattle spreading left and right, with two soft notes. */
  flutter() {
    if (!this.live) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 16; i++) { const k = i / 16; this._burst(t + k * 0.42 + rnd(0, 0.02), this._out((i % 2 ? 1 : -1) * k * 0.8, 0), { f: rnd(2600, 7200), q: 1.4, v: 0.55 * (1 - k), dur: rnd(0.006, 0.018) }); }
    const o = this._out(); this._tone(t, o, { f: 783.99, v: 0.06, dur: 0.35, type: 'triangle' }); this._tone(t + 0.07, o, { f: 1046.5, v: 0.06, dur: 0.5, type: 'triangle' });
  }
  thud(v = 0.5) { if (!this.live) return; const t = this.ctx.currentTime, o = this._out(); this._tone(t, o, { f: 105, v: v * 0.9, dur: 0.12, slide: 0.5, attack: 0.002 }); this._burst(t, o, { f: 480, q: 0.7, v: v * 0.5, dur: 0.05 }); }
  slide() { if (!this.live) return; const t = this.ctx.currentTime; this._burst(t, this._out(), { f: 420, q: 0.7, v: 0.42, dur: 0.5, attack: 0.15, slide: 1.5 }); }
  /** Ceramic ring. */
  ding() { if (!this.live) return; const t = this.ctx.currentTime, o = this._out(0.1); [[1480, 0.30, 0.9], [2893, 0.16, 0.55], [4411, 0.10, 0.32], [6230, 0.05, 0.18]].forEach(([f, v, d]) => this._tone(t, o, { f, v, dur: d })); this._burst(t, o, { f: 5200, q: 1, v: 0.3, dur: 0.008 }); }
  /** Mirror up, curtain, mirror down. */
  shutter() {
    if (!this.live) return;
    const t = this.ctx.currentTime, o = this._out(-0.1);
    const clack = (d, f, v) => { this._burst(t + d, o, { f, q: 1.2, v, dur: 0.018 }); this._burst(t + d, o, { f: f * 2.4, q: 2, v: v * 0.6, dur: 0.007 }); this._tone(t + d, o, { f: 210, v: v * 0.5, dur: 0.03, slide: 0.6 }); };
    clack(0, 1700, 0.8); clack(0.034, 2600, 0.45); clack(0.105, 1400, 0.7); this._burst(t + 0.04, o, { f: 3600, q: 8, v: 0.06, dur: 0.07, slide: 0.8 });
  }
  /** Switch on the lamp's foot. */
  click() { if (!this.live) return; const t = this.ctx.currentTime, o = this._out(0.1); [[0, 2300, 0.55], [0.052, 3100, 0.75]].forEach(([d, f, v]) => { this._burst(t + d, o, { f, q: 1.6, v, dur: 0.010 }); this._tone(t + d, o, { f: f * 0.27, v: v * 0.35, dur: 0.016 }); }); }
  chord(notes = [523.25, 659.25, 783.99], gap = 0.10, v = 0.15) {
    if (!this.live) return;
    const t = this.ctx.currentTime, o = this._out();
    notes.forEach((f, i) => { this._tone(t + i * gap, o, { f, v, dur: 1.2, attack: 0.008, type: 'triangle' }); this._tone(t + i * gap, o, { f: f * 2, v: v * 0.3, dur: 0.6, attack: 0.004 }); });
  }
}
