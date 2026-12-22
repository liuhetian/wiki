const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];

/** All sound is synthesised. `mute` silences one-shots during fast-forward. */
export class Sfx {
  constructor() { this.ctx = null; this.enabled = true; this.mute = false; this.free = 0; this.freeAt = -9; }

  /** Call from a user gesture. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = (this.ctx = new AC());
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -16; comp.ratio.value = 5;
      this.master = c.createGain();
      this.master.gain.value = this.enabled ? 0.6 : 0;
      this.master.connect(comp).connect(c.destination);
      this.out = comp;
      // a short dark echo: open air between snowbanks
      const dl = c.createDelay(1), fb = c.createGain(), lp = c.createBiquadFilter();
      dl.delayTime.value = 0.23; fb.gain.value = 0.3; lp.type = 'lowpass'; lp.frequency.value = 1700;
      this.echo = c.createGain(); this.echo.gain.value = 0.32;
      this.echo.connect(dl); dl.connect(lp); lp.connect(fb).connect(dl); lp.connect(this.master);
      const n = c.sampleRate * 2;
      this.noise = c.createBuffer(1, n, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.startLoops();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  setEnabled(on) { this.enabled = on; if (this.master) this.master.gain.setTargetAtTime(on ? 0.6 : 0, this.ctx.currentTime, 0.03); }
  ok() { return this.ctx && this.enabled && !this.mute && this.ctx.state === 'running'; }

  startLoops() {
    const c = this.ctx;
    const out = (v = 0) => { const g = c.createGain(); g.gain.value = v; g.connect(this.master); return g; };
    // engine: two detuned saws and a sub through a lowpass, with a slow chug
    const g = out(), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 180; lp.Q.value = 1.2;
    const mk = (type, vol) => { const o = c.createOscillator(), gg = c.createGain(); o.type = type; gg.gain.value = vol; o.connect(gg).connect(lp); o.start(); return o; };
    const o1 = mk('sawtooth', 0.5), o2 = mk('sawtooth', 0.4), o3 = mk('square', 0.22);
    const chug = c.createOscillator(), cg = c.createGain(), am = c.createGain();
    am.gain.value = 0.75; chug.type = 'triangle'; cg.gain.value = 0.25; chug.connect(cg).connect(am.gain); chug.start();
    const hp = c.createBiquadFilter(); // small speakers only choke on what is below this
    hp.type = 'highpass'; hp.frequency.value = 46;
    lp.connect(hp).connect(am).connect(g);
    this.engine = { g, lp, o1, o2, o3, chug };
    const nl = (type, f, q) => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const gg = out(); s.connect(fl).connect(gg); s.start(0, Math.random()); return { g: gg, f: fl }; };
    this.scrape = nl('bandpass', 1500, 0.7); // steel on the road
    this.hush = nl('lowpass', 420, 0.4); // snow mass being pushed
    this.wind = nl('bandpass', 330, 1.6);
  }

  /** speed 0..1, strain 0..1 (digging), fill 0..1 of the heap. */
  drive(t, speed, strain, fill, idle) {
    if (!this.ctx || this.mute) return;
    const now = this.ctx.currentTime, set = (p, v, k = 0.07) => p.setTargetAtTime(v, now, k);
    const e = this.engine;
    // the note sinks as the heap gets heavier and jumps up when the blade is suddenly empty
    this.free += ((this.freeAt > t - 0.22 ? 1 : 0) - this.free) * (this.freeAt > t - 0.22 ? 0.35 : 0.06);
    const f = 54 + speed * (44 - fill * 8 + this.free * 8) - strain * 10 + strain * Math.sin(t * 23) * 2.6;
    set(e.o1.frequency, f); set(e.o2.frequency, f * 1.012); set(e.o3.frequency, f * 0.5); set(e.chug.frequency, 7 + speed * 9 - strain * 2);
    set(e.lp.frequency, 190 + speed * (300 - fill * 70 + this.free * 130) - strain * 40);
    set(e.g.gain, idle * (0.1 + speed * 0.1 + strain * 0.17));
    // bare steel rings, a full blade is muffled by its own snow
    set(this.scrape.g.gain, speed * (0.066 - fill * 0.034) + strain * 0.012); set(this.scrape.f.frequency, 1150 + speed * (1250 - fill * 500));
    set(this.hush.g.gain, speed * (0.085 + fill * 0.2) + strain * 0.2); set(this.hush.f.frequency, 300 + speed * 260);
    set(this.wind.g.gain, 0.02 + 0.014 * Math.sin(t * 0.37) + 0.01 * Math.sin(t * 0.91), 0.5); set(this.wind.f.frequency, 320 + 130 * Math.sin(t * 0.23), 0.6);
  }

  tone(freq, { dur = 0.15, type = 'sine', vol = 0.18, slide = 1, delay = 0, echo = 0, attack = 0.008 } = {}) {
    if (!this.ok()) return;
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide !== 1) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur * 0.8);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    if (echo) g.connect(this.echo);
    o.start(t); o.stop(t + dur + 0.03);
  }
  hiss({ dur = 0.2, freq = 1800, q = 1, vol = 0.2, type = 'bandpass', slide = 1, delay = 0, attack = 0.012 } = {}) {
    if (!this.ok()) return;
    const c = this.ctx, t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true;
    f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t);
    if (slide !== 1) f.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random()); s.stop(t + dur + 0.03);
  }

  /** The beat: a muffled whump as the heap goes over, then the soft patter of it landing. */
  dump(p = 1, air = 0.7, t = 0) {
    this.freeAt = t;
    const k = 0.86 + Math.random() * 0.28;
    this.tone(118 * k, { dur: 0.3, type: 'sine', vol: 0.5 * p, slide: 0.36, attack: 0.004 });
    this.hiss({ dur: 0.36, freq: 780 * k, type: 'lowpass', vol: 1.0 * p, slide: 0.28 });
    this.hiss({ dur: 0.42, freq: 1500 * k, q: 0.5, vol: 0.15 * p, slide: 0.45, delay: 0.04, attack: 0.08 });
    for (const [d, v] of [[0, 0.3], [0.09, 0.17], [0.2, 0.1]]) this.hiss({ dur: 0.26, freq: (300 + d * 500) * k, type: 'lowpass', vol: v * p, slide: 0.5, delay: air * 0.88 + d, attack: 0.02 });
    this.tone(74 * k, { dur: 0.2, vol: 0.16 * p, slide: 0.55, delay: air * 0.88 });
  }
  crumble() { const k = 0.8 + Math.random() * 0.5; this.hiss({ dur: 0.16, freq: 420 * k, type: 'lowpass', vol: 0.3, slide: 0.5 }); this.tone(88 * k, { dur: 0.12, vol: 0.16, slide: 0.5 }); }
  /** Celesta note; consecutive homes climb the scale, the eighth rings out as a chord, then it starts over. */
  light(step) {
    const i = step % PENTA.length;
    const f = PENTA[i];
    if (i === PENTA.length - 1) for (const k of [0.5, 0.75]) this.tone(f * k, { dur: 1.3, type: 'triangle', vol: 0.06, echo: 1 });
    this.tone(f, { dur: 0.95, vol: 0.14, echo: 1 });
    this.tone(f * 4.01, { dur: 0.22, vol: 0.035, echo: 1 });
    this.tone(f * 2, { dur: 0.5, vol: 0.04, delay: 0.01 });
  }
  slab() { this.hiss({ dur: 0.45, freq: 900, q: 0.5, vol: 0.05, slide: 0.5, attack: 0.15 }); this.tone(95, { dur: 0.16, vol: 0.14, slide: 0.5, delay: 0.42 }); }
  chord() { [392, 493.88, 587.33, 783.99].forEach((f, i) => { this.tone(f, { dur: 1.0 + i * 0.15, type: 'triangle', vol: 0.17, delay: i * 0.12, echo: 1 }); this.tone(f * 2, { dur: 0.5, vol: 0.05, delay: i * 0.12 }); }); }
  farewell() { [783.99, 659.25, 587.33, 523.25].forEach((f, i) => this.tone(f, { dur: 0.7, type: 'triangle', vol: 0.11, delay: i * 0.16, echo: 1 })); }
  voice(kind) {
    if (kind === 'postman') for (const d of [0, 0.13]) { this.tone(2093, { dur: 0.5, vol: 0.09, delay: d, echo: 1 }); this.tone(2637 * 1.01, { dur: 0.35, vol: 0.05, delay: d }); }
    if (kind === 'dog') this.bark(2);
    if (kind === 'van') for (const d of [0, 0.2]) { this.tone(311, { dur: 0.16, type: 'square', vol: 0.1, delay: d }); this.tone(392, { dur: 0.16, type: 'square', vol: 0.085, delay: d }); }
    if (kind === 'kid') { this.tone(880, { dur: 0.22, type: 'triangle', vol: 0.12, slide: 1.7 }); this.tone(1320, { dur: 0.3, type: 'triangle', vol: 0.1, slide: 0.8, delay: 0.2 }); }
    if (kind === 'deer') for (let i = 0; i < 5; i++) this.tone(2350 + (i % 2) * 420, { dur: 0.22, vol: 0.095, delay: i * 0.09, echo: 1 });
  }
  bark(n = 1) { for (let i = 0; i < n; i++) { this.tone(430, { dur: 0.13, type: 'sawtooth', vol: 0.16, slide: 0.45, delay: i * 0.19 }); this.hiss({ dur: 0.1, freq: 900, q: 1.5, vol: 0.18, slide: 0.6, delay: i * 0.19 }); } }
  letter() { this.hiss({ dur: 0.12, freq: 3200, q: 1.2, vol: 0.04 }); this.tone(1568, { dur: 0.14, vol: 0.05, delay: 0.55, echo: 1 }); this.tone(420, { dur: 0.06, type: 'square', vol: 0.03, delay: 0.52 }); }
  hop() { this.tone(300, { dur: 0.22, vol: 0.12, slide: 2.4 }); }
  notice() { this.tone(587.33, { dur: 0.5, type: 'triangle', vol: 0.09, echo: 1 }); this.tone(698.46, { dur: 0.7, type: 'triangle', vol: 0.09, delay: 0.18, echo: 1 }); }
  thud() { this.tone(92, { dur: 0.28, vol: 0.4, slide: 0.45, attack: 0.004 }); this.hiss({ dur: 0.25, freq: 380, type: 'lowpass', vol: 0.4, slide: 0.5 }); }
  /** Brakes let go of their air once the truck stands. */
  air() { this.hiss({ dur: 0.34, freq: 3600, q: 0.6, vol: 0.035, slide: 0.6, attack: 0.015 }); }
  click() { this.tone(1200, { dur: 0.05, vol: 0.06 }); }
}
