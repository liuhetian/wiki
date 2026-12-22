import { mulberry32 } from './rand.js';

/**
 * All sounds are synthesised. Sand is made of grains: the buffers below scatter thousands of tiny
 * filtered clicks, and what changes between sounds is how dense they are and how that develops.
 *
 *   cut     continuous hiss with crackle, follows the speed of the blade
 *   tock    blade meets table
 *   fall    dense rush that thins out to single grains
 *   press   dull, low squeeze; crack() on top
 *   scrape  long dry stroke
 */
export class Sfx {
  constructor() {
    this.ctx = null; this.enabled = true; this.last = {};
    this.level = { cut: 0, press: 0, scrape: 0 };
  }

  /** Call from a user gesture. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.attach(new AC());
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  /** Build the graph on any context; tests pass an OfflineAudioContext. */
  attach(ctx) {
    this.ctx = ctx;
    const out = ctx.createDynamicsCompressor();
    out.threshold.value = -14; out.ratio.value = 3; out.connect(ctx.destination);
    this.master = ctx.createGain(); this.master.gain.value = this.enabled ? 0.9 : 0; this.master.connect(out);
    this.buf = {
      hiss: this._grains(2.0, () => 3600, 0.0012, 0.22, 1, 0.06, 0.34),
      fall: this._grains(1.25, (t) => 9000 * Math.exp(-t * 4.6) + 60 * Math.exp(-t * 1.2), 0.0017, 0.05, 2, 0.08, 0.48),
      crack: this._grains(0.32, (t) => 1500 * Math.exp(-t * 9), 0.0042, 0.02, 3, 0.04, 0.22),
      low: this._grains(2.0, () => 900, 0.010, 0.10, 4, 0.006, 0.045),
    };
    this.cut = this._loop('hiss', 'bandpass', 1500, 0.5);
    this.body = this._loop('low', 'lowpass', 900, 0.4);
    this.press = this._loop('low', 'lowpass', 420, 0.7);
    this.scrape = this._loop('hiss', 'bandpass', 2300, 0.9);
  }

  /** density(t): grains per second; tail: decay of one grain in seconds; bed: steady noise underneath; lo..hi: pitch range (1 = Nyquist). */
  _grains(dur, density, tail, bed, seed, lo, hi) {
    const sr = this.ctx.sampleRate, n = Math.floor(sr * dur), b = this.ctx.createBuffer(1, n, sr), d = b.getChannelData(0), r = mulberry32(seed * 131);
    const len = Math.floor(sr * tail * 6);
    for (let i = 0; i < n; i++) {
      const rate = density(i / sr);
      if (r() < rate / sr) {
        const a = (0.15 + 0.85 * r() ** 3) * (r() < 0.5 ? -1 : 1), w = (lo + r() * (hi - lo)) * Math.PI, dec = 1 / (tail * sr * (0.5 + r()));
        for (let k = 0; k < len; k++) d[(i + k) % n] += a * Math.exp(-k * dec) * Math.cos(k * w);
      }
      d[i] += (r() * 2 - 1) * bed * 0.16 * Math.min(1, rate / 2000);
    }
    let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(d[i]));
    for (let i = 0; i < n; i++) d[i] /= m || 1;
    return b;
  }
  _loop(buf, type, freq, q) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.buf[buf]; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
    s.connect(f).connect(g).connect(this.master); s.start();
    return { s, f, g };
  }
  _set(l, vol, freq, rate, tc = 0.045) {
    const t = this.ctx.currentTime;
    l.g.gain.setTargetAtTime(vol, t, tc); l.f.frequency.setTargetAtTime(freq, t, 0.05); l.s.playbackRate.setTargetAtTime(rate, t, 0.05);
  }

  setEnabled(on) { this.enabled = on; if (this.master) this.master.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.02); }
  ok() { return !!this.ctx && this.enabled && (this.ctx.state === 'running' || this.ctx.length != null); }

  /** speed 0..1 of the blade inside the sand, y its height 0..1 (pitch drops as it sinks), wave 0/1. */
  setCut(speed, y = 1, wave = 0, depth = 0) {
    if (!this.ctx) return;
    const s = speed < 0.015 ? 0 : speed;
    const rip = wave ? 0.50 + 0.50 * Math.sin(depth * 26) : 1; // the crinkle blade purrs
    this._set(this.cut, Math.sqrt(s) * 0.95 * rip, (1000 + 1900 * s) * (0.75 + 0.25 * y) * (wave ? 0.86 : 1), 0.70 + 0.60 * s, wave ? 0.015 : 0.045);
    this._set(this.body, Math.sqrt(s) * 0.42 * rip, 500 + 600 * s, 0.8 + 0.7 * s, wave ? 0.015 : 0.045);
  }
  /** Plate: force 0..1. */
  setPress(force) { if (this.ctx) this._set(this.press, force * 0.65, 240 + 260 * force, 0.5 + 0.3 * force, 0.07); }
  setScrape(v) { if (this.ctx) this._set(this.scrape, v * 0.8, 2600 + 1200 * v, 1.05 + 0.5 * v, 0.07); }

  _gap(name, s) { const t = this.ctx.currentTime; if (t - (this.last[name] ?? -9) < s) return true; this.last[name] = t; return false; }
  _play(buf, { vol = 1, rate = 1, type = 'lowpass', freq = 9000, q = 0.5, delay = 0, slide = 1 } = {}) {
    if (!this.ok()) return;
    const c = this.ctx, t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.buf[buf]; s.playbackRate.value = rate; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t); if (slide !== 1) f.frequency.exponentialRampToValueAtTime(freq * slide, t + s.buffer.duration / rate);
    g.gain.value = vol; s.connect(f).connect(g).connect(this.master); s.start(t);
  }
  tone(freq, { dur = 0.15, type = 'sine', vol = 0.18, slide = 1, delay = 0, attack = 0.004 } = {}) {
    if (!this.ok()) return;
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide !== 1) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur * 0.7);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }

  /** Blade on table: short, woody, quiet. */
  tock() {
    if (!this.ok()) return;
    const t = this.ctx.currentTime; // the hiss breaks off first, so the knock stands alone
    for (const l of [this.cut, this.body]) l.g.gain.setTargetAtTime(0, t, 0.010);
    this.tone(395, { dur: 0.10, type: 'triangle', vol: 0.78, slide: 0.62, attack: 0.001, delay: 0.012 });
    this.tone(198, { dur: 0.13, type: 'sine', vol: 0.46, slide: 0.75, attack: 0.002, delay: 0.012 });
    this.tone(1250, { dur: 0.03, type: 'sine', vol: 0.30, slide: 0.7, attack: 0.001, delay: 0.012 });
  }
  /** The slice leans: a few grains tick loose, rising in number until it breaks up. */
  lean() { for (const [d, v] of [[0.13, 0.07], [0.22, 0.11], [0.31, 0.17]]) this._play('crack', { vol: v, rate: 0.75 + Math.random() * 0.4, freq: 3400, delay: d }); }
  /** A slice turning to sand; size 0..1. */
  fall(size = 0.6, chip = false) {
    this._play('fall', { vol: 0.55 + 0.5 * size, rate: chip ? 0.8 : 0.95 + Math.random() * 0.12, freq: 7200, slide: 0.45 });
    this.tone(92, { dur: 0.16, vol: 0.10 + 0.12 * size, slide: 0.7, delay: 0.16, attack: 0.02 });
  }
  clack() { this._play('crack', { vol: 0.4, rate: 1.5, freq: 3200 }); this.tone(240, { dur: 0.05, vol: 0.10, slide: 0.6 }); }
  crack(v = 0.6) { if (!this.ok() || this._gap('crack', 0.035)) return; this._play('crack', { vol: v, rate: 0.7 + Math.random() * 0.6, freq: 2600, slide: 0.6 }); }
  thud(v = 0.5) { this.tone(105, { dur: 0.20, vol: v * 0.5, slide: 0.55, attack: 0.004 }); this._play('crack', { vol: v * 0.35, rate: 0.6, freq: 1300 }); }
  /** A hard little ball hits the table. */
  ball(v, pitch) {
    if (!this.ok() || this._gap('ball', 0.018)) return;
    const f = 1500 * pitch;
    this.tone(f, { dur: 0.09, vol: 0.34 * v, attack: 0.001 }); this.tone(f * 2.76, { dur: 0.04, vol: 0.14 * v, attack: 0.001 });
  }
  tap() { this.tone(620, { dur: 0.06, type: 'triangle', vol: 0.08, slide: 1.25 }); }
  turn() { this.tone(150, { dur: 0.9, vol: 0.05, slide: 1.35, attack: 0.25 }); }
  /** One block finished: two soft notes. */
  done() { this.tone(587.33, { dur: 0.5, type: 'triangle', vol: 0.07, delay: 0.35, attack: 0.01 }); this.tone(880, { dur: 0.7, type: 'triangle', vol: 0.07, delay: 0.47, attack: 0.01 }); }
  /** Rising chord for "done". */
  chime(notes = [392, 523.25, 659.25, 783.99, 1046.5]) {
    notes.forEach((f, i) => { this.tone(f, { dur: 1.5 - i * 0.12, type: 'triangle', vol: 0.15, delay: i * 0.13, attack: 0.01 }); this.tone(f * 2, { dur: 0.8, vol: 0.04, delay: i * 0.13 }); });
  }
  sleep() { if (this.ctx) { this.quiet(); this.ctx.suspend(); } }
  wake() { if (this.ctx) this.ctx.resume(); }
  quiet() { this.setCut(0); this.setPress(0); this.setScrape(0); }
}
