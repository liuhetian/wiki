// All sound is synthesised. One-shots plus loops whose level and colour follow the water.
export class Sfx {
  constructor(offlineCtx = null) {
    this.ctx = null; this.enabled = true; this.loops = {}; this.want = {};
    if (offlineCtx) { this.offline = true; this._init(offlineCtx); }
  }

  /** Needs a user gesture once. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { this._init(new AC()); } catch { return; }
    }
    if (this.ctx.state === 'suspended' && !this.offline) this.ctx.resume();
  }

  _init(ctx) {
    this.ctx = ctx;
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 5;
    this.master = ctx.createGain(); this.master.gain.value = this.enabled ? 0.6 : 0;
    this.master.connect(lim).connect(ctx.destination);
    const n = ctx.sampleRate * 3;
    this.noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this._build();
    for (const [k, v] of Object.entries(this.want)) this.set(k, ...v);
  }

  setEnabled(on) { this.enabled = on; if (this.master) this.master.gain.setTargetAtTime(on ? 0.6 : 0, this.ctx.currentTime, 0.03); }
  ok() { return this.ctx && this.enabled && (this.offline || this.ctx.state === 'running'); }

  _noise(rate = 1) { const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * 2); return s; }
  _filter(type, f, q) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
  _gain(v) { const g = this.ctx.createGain(); g.gain.value = v; return g; }

  _build() {
    const c = this.ctx, add = (key, vol, out, freq) => { const g = this._gain(0); out.connect(g).connect(this.master); this.loops[key] = { g, vol, freq }; };
    // nozzle hiss: two bands, the pair moves up for the needle jet
    { const s = this._noise(), hp = this._filter('highpass', 2600, 0.5), bp = this._filter('peaking', 5200, 1.1); bp.gain.value = 13; s.connect(hp).connect(bp); add('hiss', 0.1, bp, [hp.frequency, bp.frequency]); }
    // the whistle only a thin jet has
    { const s = this._noise(), b = this._filter('bandpass', 7400, 9); s.connect(b); add('whistle', 0.5, b, [b.frequency]); }
    // water on tiles
    { const s = this._noise(0.7), b = this._filter('bandpass', 950, 0.55), l = this._filter('lowpass', 2600, 0.4); s.connect(b).connect(l); add('floor', 0.42, l, [b.frequency]); }
    // dirt tearing loose: a coarse, crumbling rasp under the water
    { const s = this._noise(0.42), b = this._filter('bandpass', 420, 1.4), g = this._gain(0.55), lfo = c.createOscillator(), lg = this._gain(0.45); lfo.type = 'sawtooth'; lfo.frequency.value = 31; lfo.connect(lg).connect(g.gain); lfo.start(); s.connect(b).connect(g); add('grit', 1.0, g, [b.frequency]); }
    // bare glaze: the thin bright sheet of sound water makes on something clean
    { const s = this._noise(1), b = this._filter('bandpass', 3300, 2.2); s.connect(b); add('glaze', 0.26, b); }
    // water drumming on a clay jar: hollow resonance
    { const s = this._noise(0.8), m = this._gain(1); for (const [f, q, v] of [[318, 14, 3.2], [512, 18, 2.2], [840, 12, 1]]) { const b = this._filter('bandpass', f, q), g = this._gain(v); s.connect(b).connect(g).connect(m); } add('clay', 0.62, m); }
    // and on iron: bright, ringing
    { const s = this._noise(1), m = this._gain(1); for (const [f, q, v] of [[1730, 34, 3.4], [2890, 40, 3], [4420, 38, 2.2]]) { const b = this._filter('bandpass', f, q), g = this._gain(v); s.connect(b).connect(g).connect(m); } add('iron', 0.52, m); }
    // stone and fabric: dull
    { const s = this._noise(0.6), b = this._filter('lowpass', 620, 0.9); s.connect(b); add('soft', 0.42, b); }
    // drain gurgle: low band, wobbling
    { const s = this._noise(0.5), b = this._filter('bandpass', 210, 5), g = this._gain(0.6), lfo = c.createOscillator(), lg = this._gain(95), lfo2 = c.createOscillator(), lg2 = this._gain(0.5);
      lfo.frequency.value = 5.3; lfo2.frequency.value = 2.7; lfo.connect(lg).connect(b.frequency); lfo2.connect(lg2).connect(g.gain); lfo.start(); lfo2.start(); s.connect(b).connect(g); add('gurgle', 1.5, g); }
    // fountain trickle
    { const s = this._noise(0.9), b = this._filter('bandpass', 2300, 0.8), g = this._gain(0.7), lfo = c.createOscillator(), lg = this._gain(0.3); lfo.frequency.value = 7.1; lfo.connect(lg).connect(g.gain); lfo.start(); s.connect(b).connect(g); add('fountain', 0.09, g); }
    // the sea breathing a long way down
    { const s = this._noise(0.5), b = this._filter('lowpass', 480, 0.4), g = this._gain(0.55), lfo = c.createOscillator(), lg = this._gain(0.4); lfo.frequency.value = 0.11; lfo.connect(lg).connect(g.gain); lfo.start(); s.connect(b).connect(g); add('sea', 0.2, g); }
    // cicadas: narrow high noise, chopped
    { const s = this._noise(1), b = this._filter('bandpass', 4800, 16), g = this._gain(0.5), chop = c.createOscillator(), cg = this._gain(0.5), slow = c.createOscillator(), sg = this._gain(0.35), g2 = this._gain(0.6);
      chop.type = 'triangle'; chop.frequency.value = 21; slow.frequency.value = 0.17; chop.connect(cg).connect(g.gain); slow.connect(sg).connect(g2.gain); chop.start(); slow.start(); s.connect(b).connect(g).connect(g2); add('cicada', 0.11, g2); }
  }

  /** Level 0..1 (smoothed), optional frequencies for the loop's filters. */
  set(key, level, ...freqs) {
    if (!this.ctx) { if (key === 'sea' || key === 'cicada' || key === 'fountain') this.want[key] = [level]; return; }
    const l = this.loops[key], t = this.ctx.currentTime;
    if (!l) return;
    const v = Math.max(0, level) * l.vol;
    if (Math.abs((l.last ?? -1) - v) > 0.0005) { l.g.gain.setTargetAtTime(v, t, level > 0 ? 0.045 : 0.07); l.last = v; }
    freqs.forEach((f, i) => { if (l.freq?.[i] && Math.abs((l[`f${i}`] ?? 0) - f) > 2) { l.freq[i].setTargetAtTime(f, t, 0.07); l[`f${i}`] = f; } });
  }

  tone(freq, { dur = 0.15, type = 'sine', vol = 0.18, slide = 1, delay = 0 } = {}) {
    if (!this.ok()) return;
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this._gain(0.0001);
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide !== 1) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur * 0.7);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.03);
  }

  burst({ dur = 0.2, freq = 1800, q = 1, vol = 0.2, type = 'bandpass', slide = 1, delay = 0 } = {}) {
    if (!this.ok()) return;
    const t = this.ctx.currentTime + delay, s = this.ctx.createBufferSource(), f = this._filter(type, freq, q), g = this._gain(0.0001);
    s.buffer = this.noiseBuf; s.loop = true; f.frequency.setValueAtTime(freq, t);
    if (slide !== 1) f.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.03);
  }

  /** A small thing came clean. */
  ding(k = 1) { for (const [m, v, d] of [[1, 0.3, 1.0], [2.76, 0.13, 0.55], [5.4, 0.06, 0.28]]) this.tone(1318 * k * m, { dur: d, vol: v }); }
  /** A whole area is done: four rising notes. */
  chime(base = 523.25) { [1, 1.25992, 1.49831, 2].forEach((m, i) => { this.tone(base * m, { dur: 0.9, type: 'triangle', vol: 0.2, delay: i * 0.13 }); this.tone(base * m * 2, { dur: 0.6, vol: 0.06, delay: i * 0.13 }); }); }
  finale() { [1, 1.25992, 1.49831, 2, 2.51984, 2.99661].forEach((m, i) => { this.tone(392 * m, { dur: 1.5, type: 'triangle', vol: 0.16, delay: i * 0.16 }); this.tone(784 * m, { dur: 0.9, vol: 0.05, delay: i * 0.16 }); }); }
  /** A small bright tick as a patch of tile shows. */
  glint(k = 1) { this.tone(2093 * k, { dur: 0.16, vol: 0.05 }); }
  drip() { this.tone(900 + Math.random() * 500, { dur: 0.07, slide: 1.6, vol: 0.07 }); }
  shimmer() { this.burst({ dur: 1.5, freq: 2500, slide: 3.2, q: 3, vol: 0.12 }); }
  pop(k = 1) { this.tone(430 * k, { dur: 0.16, slide: 1.9, vol: 0.32 }); }
  click() { this.tone(1900, { dur: 0.035, type: 'square', vol: 0.05 }); this.burst({ dur: 0.04, freq: 3200, vol: 0.12 }); }
  trigger() { this.burst({ dur: 0.12, freq: 1500, slide: 3, q: 0.8, vol: 0.45 }); this.tone(150, { dur: 0.1, slide: 0.6, vol: 0.36 }); }
  release() { this.burst({ dur: 0.22, freq: 4200, slide: 0.3, q: 0.9, vol: 0.28 }); }
  creak() { for (let i = 0; i < 5; i++) this.tone(190 + i * 23 + Math.random() * 14, { dur: 0.16, type: 'sawtooth', vol: 0.07, slide: 1.16, delay: i * 0.12 }); }
  meow() {
    if (!this.ok()) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), f = this._filter('bandpass', 1100, 3), g = this._gain(0.0001);
    o.type = 'sawtooth'; o.frequency.setValueAtTime(520, t); o.frequency.linearRampToValueAtTime(760, t + 0.14); o.frequency.linearRampToValueAtTime(430, t + 0.5);
    f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(2100, t + 0.17); f.frequency.linearRampToValueAtTime(800, t + 0.5);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.34, t + 0.06); g.gain.setValueAtTime(0.34, t + 0.24); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.54);
    o.connect(f).connect(g).connect(this.master); o.start(t); o.stop(t + 0.6);
  }
  pour() { for (let i = 0; i < 6; i++) this.tone(640 + i * 90 + Math.random() * 60, { dur: 0.09, slide: 1.5, vol: 0.06, delay: i * 0.07 }); }
}
