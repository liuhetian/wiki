// DOM overlay in the toy's own look: a shipping-label card, plain white pills, a small combo counter.
const CSS = `
:root { --ink: #2b2926; --label: rgba(247, 244, 238, 0.93); --accent: #b4552d; }
.ui { position: fixed; inset: 0; pointer-events: none; font-family: "PingFang SC", "Noto Sans SC", "Noto Sans CJK SC", "Microsoft YaHei", "Helvetica Neue", Arial, sans-serif; color: var(--ink); user-select: none; -webkit-user-select: none; }
body.shot .ui { display: none; }
.ui .title { position: absolute; left: 18px; top: 18px; width: 186px; padding: 10px 14px 12px; border-radius: 5px; background: var(--label); box-shadow: 0 1px 0 rgba(255,255,255,.7) inset, 0 8px 22px rgba(10, 20, 16, .28); }
.ui .title a { pointer-events: auto; color: inherit; opacity: .5; font-size: 12px; text-decoration: none; }
.ui .title a:hover { opacity: 1; }
.ui .title h1 { margin: 5px 0 0; font-size: 23px; line-height: 1.25; font-weight: 700; letter-spacing: .08em; }
.ui .title h1 small { font-size: 13px; font-weight: 400; letter-spacing: .06em; opacity: .62; margin-left: 8px; }
.ui .title .code { height: 15px; margin: 7px 0 7px; opacity: .78; background: repeating-linear-gradient(90deg, #2b2926 0 2px, transparent 2px 4px, #2b2926 4px 5px, transparent 5px 9px, #2b2926 9px 12px, transparent 12px 14px, #2b2926 14px 15px, transparent 15px 18px, #2b2926 18px 22px, transparent 22px 25px); }
.ui .meter { display: block; font-size: 13px; font-variant-numeric: tabular-nums; letter-spacing: .03em; }
.ui .bar { height: 3px; margin-top: 7px; border-radius: 2px; background: rgba(43, 41, 38, .13); overflow: hidden; }
.ui .bar i { display: block; height: 100%; width: 0; background: var(--accent); transition: width .2s; }
.ui .buttons { position: absolute; right: 18px; top: 18px; display: flex; gap: 8px; }
.ui button { pointer-events: auto; font: inherit; font-size: 13px; letter-spacing: .06em; color: var(--ink); border: 0; min-width: 60px; padding: 9px 15px; border-radius: 5px; background: var(--label); box-shadow: 0 6px 16px rgba(10, 20, 16, .25); cursor: pointer; transition: transform .12s, background .2s; }
.ui button:hover { background: #fff; } .ui button:active { transform: translateY(1px) scale(.97); }
.ui button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.ui button.off { color: rgba(43, 41, 38, .45); text-decoration: line-through; }
.ui .hint { position: absolute; left: 50%; bottom: 14px; transform: translateX(-50%); padding: 7px 18px; border-radius: 5px; background: rgba(24, 33, 30, .72); color: #f5f1e8; font-size: 14px; letter-spacing: .08em; white-space: nowrap; transition: opacity .3s; }
.ui .hint:empty { opacity: 0; }

.ui .blink { position: absolute; inset: 0; background: #1d2b27; opacity: 0; transition: opacity .45s ease-out; }
.ui .blink.on { opacity: 1; transition: none; }
.ui .combo { position: absolute; right: 26px; top: 74px; text-align: right; color: #fff; font-weight: 700; font-size: 34px; line-height: 1; font-variant-numeric: tabular-nums; text-shadow: 0 2px 10px rgba(0, 0, 0, .45); opacity: 0; transform: scale(.8); transform-origin: 100% 0; transition: opacity .35s, transform .35s; }
.ui .combo.show { opacity: .96; transform: none; transition: opacity .05s, transform .05s; }
.ui .combo.kick { transform: scale(1.14); }
.ui .combo small { display: block; margin-top: 4px; font-size: 12px; font-weight: 400; letter-spacing: .12em; opacity: .8; }
.ui .toast { position: absolute; left: 50%; top: 17%; transform: translate(-50%, 12px); opacity: 0; transition: opacity .6s, transform .6s; text-align: center; color: #fff8ec; font-size: 42px; font-weight: 700; letter-spacing: .16em; text-indent: .16em; text-shadow: 0 2px 18px rgba(0, 0, 0, .55); }
.ui .toast.show { opacity: 1; transform: translate(-50%, 0); }
.ui .toast small { display: block; margin-top: 12px; font-size: 15px; font-weight: 400; letter-spacing: .1em; text-indent: .1em; opacity: .85; }
@media (max-width: 640px) {
  .ui .title { left: 12px; top: 12px; width: 158px; padding: 8px 12px 10px; }
  .ui .title h1 { font-size: 19px; } .ui .title h1 small { font-size: 12px; margin-left: 6px; } .ui .title .code { height: 11px; margin: 5px 0; }
  .ui .buttons { right: 12px; top: 12px; } .ui button { min-width: 0; min-height: 40px; padding: 9px 13px; }
  .ui .hint { bottom: calc(24px + env(safe-area-inset-bottom)); font-size: 14px; padding: 10px 16px; }
  .ui .combo { right: 16px; top: 66px; font-size: 30px; } .ui .toast { font-size: 32px; top: 20%; width: 90vw; }
}
@media (max-height: 480px) {
  .ui .title { left: 10px; top: 10px; width: 138px; padding: 6px 10px 8px; }
  .ui .title h1 { margin: 2px 0 0; font-size: 16px; } .ui .title h1 small { font-size: 11px; margin-left: 5px; } .ui .title .code { display: none; } .ui .title a, .ui .meter { font-size: 11px; }
  .ui .buttons { right: 10px; top: 10px; } .ui .hint { bottom: 8px; font-size: 12px; padding: 5px 14px; }
  .ui .toast { top: 5%; font-size: 24px; } .ui .toast small { margin-top: 4px; font-size: 12px; } .ui .combo { top: 58px; font-size: 26px; }
}
`;

export class UI {
  constructor({ title, subtitle, home = '../../', buttons }) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const root = document.createElement('div'); root.className = 'ui';
    root.innerHTML = `<div class="blink"></div><div class="title"><a href="${home}">← 游戏玩法</a><h1></h1><div class="code"></div><span class="meter"></span><div class="bar"><i></i></div></div>
      <div class="buttons"></div><div class="combo"><span></span><small>连破</small></div><div class="hint"></div><div class="toast"></div>`;
    const h1 = root.querySelector('h1'), sm = document.createElement('small');
    h1.textContent = title; sm.textContent = subtitle; h1.appendChild(sm);
    document.body.appendChild(root);
    const $ = (s) => root.querySelector(s);
    this.el = { blink: $('.blink'), meter: $('.meter'), bar: $('.bar i'), hint: $('.hint'), toast: $('.toast'), combo: $('.combo'), comboN: $('.combo span') };
    this.btn = {};
    for (const b of buttons) {
      const e = document.createElement('button'); e.type = 'button'; e.textContent = b.label;
      let on = true;
      e.addEventListener('click', () => { if (b.toggle) { on = !on; e.classList.toggle('off', !on); e.setAttribute('aria-pressed', String(on)); b.onClick(on); } else b.onClick(); e.blur(); });
      $('.buttons').appendChild(e); this.btn[b.key] = e;
    }
  }
  _text(el, t) { if (el.textContent !== t) el.textContent = t; }
  hint(t) { this._text(this.el.hint, t); }
  meter(t) { this._text(this.el.meter, t); }
  progress(k) { const w = `${Math.round(k * 1000) / 10}%`; if (this._w !== w) { this._w = w; this.el.bar.style.width = w; } }
  combo(n) {
    const c = this.el.combo;
    if (n === this._n) return;
    this._n = n;
    if (n < 5) { c.classList.remove('show', 'kick'); return; }
    this._text(this.el.comboN, String(n));
    c.classList.add('show', 'kick');
    clearTimeout(this._kt); this._kt = setTimeout(() => c.classList.remove('kick'), 60);
  }
  toast(t, sub = '') { const e = this.el.toast; e.textContent = t; if (sub) { const s = document.createElement('small'); s.textContent = sub; e.appendChild(s); } e.classList.add('show'); }
  /** Runs fn behind a short blackout, so rebuilding the table does not show. */
  blink(fn) {
    const b = this.el.blink;
    b.classList.add('on');
    fn();
    setTimeout(() => b.classList.remove('on'), 40);
  }
  hideToast() { this.el.toast.classList.remove('show'); }
}
