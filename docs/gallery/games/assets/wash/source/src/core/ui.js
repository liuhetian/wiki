// DOM overlay in the toy's own look: whitewash card, cobalt ink, a strip of painted tile.
const TILE_SVG = encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10" viewBox="0 0 20 10"><rect width="20" height="10" fill="#f4f1e6"/><path d="M0 5 5 0l5 5-5 5zM10 5l5-5 5 5-5 5z" fill="#1f4fa8"/><path d="M3 5l2-2 2 2-2 2zM13 5l2-2 2 2-2 2z" fill="#f4d03f"/></svg>');
const CSS = `
:root { --ink: #17396f; --blue: #1f4fa8; --lime: #fbfaf4; }
.ui { position: fixed; inset: 0; pointer-events: none; font-family: "PingFang SC", "HarmonyOS Sans SC", "Noto Sans SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif; color: var(--ink); user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent; }
.ui .card { position: absolute; left: 16px; top: 14px; width: 216px; padding: 16px 16px 13px; border-radius: 10px; background: rgba(251, 250, 244, 0.93); box-shadow: 0 6px 20px rgba(16, 50, 100, 0.2); overflow: hidden; box-sizing: border-box; }
.ui .card::before { content: ""; position: absolute; left: 0; right: 0; top: 0; height: 8px; background: url("data:image/svg+xml,${TILE_SVG}") 0 0 / 16px 8px; }
.ui .card a { pointer-events: auto; color: var(--blue); opacity: 0.75; font-size: 12px; text-decoration: none; }
.ui .card a:hover { opacity: 1; text-decoration: underline; }
.ui .name { display: flex; align-items: baseline; gap: 8px; margin-top: 3px; white-space: nowrap; }
.ui .name b { font-size: 21px; font-weight: 800; letter-spacing: 0.05em; }
.ui .name small { font-size: 12px; opacity: 0.7; }
.ui .meter { display: block; margin-top: 7px; font-size: 14px; font-weight: 600; color: var(--blue); font-variant-numeric: tabular-nums; }
.ui .bar { height: 8px; margin-top: 6px; border-radius: 4px; background: #d5d0c0; overflow: hidden; }
.ui .bar i { display: block; height: 100%; width: 0; border-radius: 4px; background: linear-gradient(90deg, #1f4fa8, #39a0e0); }
.ui .dots { display: flex; gap: 8px; margin-top: 8px; }
.ui .dots span { width: 9px; height: 9px; border-radius: 50%; box-sizing: border-box; border: 2px solid #b9b39f; }
.ui .dots span.now { border-color: var(--blue); transform: scale(1.15); }
.ui .dots span.ok { border-color: #f4c62f; background: #f4d03f; }
.ui .hint { position: absolute; left: 50%; bottom: 20px; transform: translateX(-50%); background: rgba(251, 250, 244, 0.94); padding: 10px 20px; border-radius: 999px; font-size: 15px; font-weight: 600; box-shadow: 0 4px 16px rgba(16, 50, 100, 0.18); white-space: nowrap; transition: opacity 0.25s; }
.ui .hint:empty { opacity: 0; }
.ui .hint.warm { background: #f4d03f; }
.ui .buttons { position: absolute; right: 16px; top: 14px; display: flex; gap: 8px; align-items: center; }
.ui button { pointer-events: auto; font: inherit; font-size: 14px; font-weight: 600; color: var(--ink); background: rgba(251, 250, 244, 0.94); border: 0; border-radius: 9px; padding: 0 14px; height: 38px; cursor: pointer; box-shadow: 0 3px 10px rgba(16, 50, 100, 0.18); touch-action: manipulation; white-space: nowrap; }
.ui button:hover { background: #fff; }
.ui button:active { transform: translateY(1px); }
.ui button:focus-visible { outline: 3px solid #f4d03f; outline-offset: 2px; }
.ui .seg { display: flex; pointer-events: auto; border-radius: 9px; box-shadow: 0 3px 10px rgba(16, 50, 100, 0.18); overflow: hidden; background: rgba(251, 250, 244, 0.94); }
.ui .seg button { border-radius: 0; box-shadow: none; background: transparent; display: flex; align-items: center; gap: 6px; }
.ui .seg button.on { background: var(--blue); color: #fff; }
.ui .seg svg { width: 20px; height: 20px; }
.ui button.off { color: #8d8a7e; }
.ui button.go { background: #f4d03f; animation: go 1.6s ease-in-out infinite; }
@keyframes go { 50% { transform: scale(1.07); } }
@media (prefers-reduced-motion: reduce) { .ui button.go { animation: none; } }
.ui .toast { position: absolute; left: 50%; top: 34%; transform: translate(-50%, -50%) scale(0.86); background: rgba(251, 250, 244, 0.96); padding: 26px 38px 20px; border-radius: 12px; font-size: 27px; font-weight: 800; letter-spacing: 0.08em; box-shadow: 0 10px 36px rgba(16, 50, 100, 0.26); opacity: 0; visibility: hidden; transition: opacity 0.3s, transform 0.45s cubic-bezier(.2,1.5,.4,1), visibility 0.3s; text-align: center; white-space: nowrap; overflow: hidden; }
.ui .toast::before { content: ""; position: absolute; left: 0; right: 0; top: 0; height: 10px; background: url("data:image/svg+xml,${TILE_SVG}") 0 0 / 20px 10px; }
.ui .toast small { display: block; font-size: 14px; font-weight: 500; opacity: 0.8; margin-top: 6px; letter-spacing: 0.02em; }
.ui .toast.show { opacity: 1; visibility: visible; transform: translate(-50%, -50%) scale(1); }
.ui .wash { position: absolute; inset: 0; background: radial-gradient(circle at 50% 60%, #fff 0%, #e6f5ff 100%); opacity: 0; transition: opacity 0.75s ease-out; }
.ui .wash.on { opacity: 1; transition: none; }
.ui .wash span { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); font-size: 18px; font-weight: 700; letter-spacing: 0.1em; color: var(--blue); }
body.shot .ui { display: none; }
@media (max-width: 640px) {
  .ui .card { left: 10px; top: 10px; width: 186px; padding: 14px 12px 10px; }
  .ui .name b { font-size: 17px; } .ui .name small { font-size: 11px; } .ui .meter { font-size: 13px; margin-top: 4px; white-space: nowrap; letter-spacing: -0.02em; } .ui .card a { font-size: 11px; }
  .ui .buttons { right: 10px; top: 10px; flex-direction: column; align-items: flex-end; }
  .ui .seg { position: fixed; left: 12px; bottom: calc(16px + env(safe-area-inset-bottom)); }
  .ui .seg button { height: 48px; padding: 0 15px; }
  .ui .hint { bottom: calc(78px + env(safe-area-inset-bottom)); left: 12px; transform: none; font-size: 14px; padding: 8px 15px; }
  .ui .toast { font-size: 22px; padding: 24px 26px 18px; }
}
`;
const FAN = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M10 17 3 5M10 17 7.6 3.4M10 17l2.4-13.6M10 17l7-12"/></svg>';
const JET = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M10 17V4"/></svg>';

export class UI {
  constructor({ onNozzle, onSound, onReset }) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const r = (this.root = document.createElement('div')); r.className = 'ui';
    r.innerHTML = `<div class="wash on"><span>正在接水管…</span></div>
      <div class="card"><a href="../../">← 游戏玩法</a><div class="name"><b>高压水枪</b><small>地中海院子</small></div>
        <span class="meter"></span><div class="bar"><i></i></div><div class="dots"><span></span><span></span><span></span></div></div>
      <div class="buttons"><div class="seg" role="group" aria-label="喷头"><button data-n="fan">${FAN}扇形</button><button data-n="jet">${JET}点射</button></div><button data-b="sound">声音 开</button><button data-b="reset">重来</button></div>
      <div class="hint"></div><div class="toast"></div>`;
    document.body.appendChild(r);
    const $ = (s) => r.querySelector(s);
    this.meterEl = $('.meter'); this.barEl = $('.bar i'); this.hintEl = $('.hint'); this.toastEl = $('.toast');
    this.resetEl = $('[data-b=reset]');
    this.dots = [...r.querySelectorAll('.dots span')];
    this.seg = [...r.querySelectorAll('.seg button')];
    for (const b of this.seg) b.addEventListener('click', () => { onNozzle(b.dataset.n); b.blur(); });
    const snd = $('[data-b=sound]'); let on = true;
    snd.addEventListener('click', () => { on = !on; snd.textContent = on ? '声音 开' : '声音 关'; snd.classList.toggle('off', !on); onSound(on); snd.blur(); });
    $('[data-b=reset]').addEventListener('click', (e) => { onReset(); e.currentTarget.blur(); });
  }
  nozzle(key) { for (const b of this.seg) { b.classList.toggle('on', b.dataset.n === key); b.setAttribute('aria-pressed', b.dataset.n === key); } }
  meter(t) { if (this._m !== t) this.meterEl.textContent = this._m = t; }
  progress(k) { const w = `${(Math.max(0, Math.min(1, k)) * 100).toFixed(1)}%`; if (this._w !== w) this.barEl.style.width = this._w = w; }
  regions(now, done) { const k = `${now}/${done}`; if (this._d === k) return; this._d = k; this.dots.forEach((d, i) => { d.className = i < done ? 'ok' : i === now ? 'now' : ''; }); }
  hint(t, warm = false) { if (this._h !== t) this.hintEl.textContent = this._h = t; this.hintEl.classList.toggle('warm', warm); }
  /** Point at the 重来 button once there is nothing left to wash. */
  nudge(on) { if (this._n !== on) { this._n = on; this.resetEl.classList.toggle('go', on); } }
  /** A puff of white spray that covers the cut to a new round. */
  ready() { const w = this.root.querySelector('.wash'); w.classList.remove('on'); w.firstElementChild?.remove(); }
  flash() { const w = this.root.querySelector('.wash'); w.classList.add('on'); void w.offsetWidth; requestAnimationFrame(() => requestAnimationFrame(() => w.classList.remove('on'))); }
  toast(t, sub = '') { this.toastEl.textContent = t; if (sub) { const s = document.createElement('small'); s.textContent = sub; this.toastEl.appendChild(s); } this.toastEl.classList.add('show'); }
  hideToast() { this.toastEl.classList.remove('show'); }
}
