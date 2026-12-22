// DOM overlay dressed as sewing things: a stitched linen label, a progress bar that is a thread
// being sewn by a needle, and stitched patches for buttons.
const CSS = `
:root { --ink: #3b3330; --cloth: #f3ecdd; --rose: #c94f6d; --indigo: #2f4a7a; }
.ui { position: fixed; inset: 0; pointer-events: none; color: var(--ink); user-select: none; -webkit-user-select: none;
  font-family: "Kaiti SC", "STKaiti", "KaiTi", "LXGW WenKai", "Noto Serif SC", "Noto Serif CJK SC", serif; }
.ui .patch { background-color: var(--cloth);
  background-image: repeating-linear-gradient(0deg, rgba(120,95,60,.07) 0 1px, transparent 1px 3px), repeating-linear-gradient(90deg, rgba(120,95,60,.07) 0 1px, transparent 1px 3px);
  box-shadow: 0 1px 0 rgba(255,255,255,.7) inset, 0 2px 5px rgba(70,50,25,.28); position: relative; }
.ui .patch::before { content: ""; position: absolute; inset: 4px; border: 1.5px dashed var(--st, rgba(201,79,109,.75)); border-radius: inherit; pointer-events: none; }
.ui .title { position: absolute; left: 12px; top: 10px; padding: 9px 16px 9px; border-radius: 7px; width: 178px; }
.ui .title .top { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; white-space: nowrap; }
.ui .title a { pointer-events: auto; color: inherit; opacity: .55; font-size: 12px; text-decoration: none; letter-spacing: .05em; }
.ui .title a:hover { opacity: 1; }
.ui .title .name { display: flex; align-items: baseline; gap: 9px; margin-top: 0; line-height: 1.25; }
.ui .title b { font-size: 23px; font-weight: 600; letter-spacing: .1em; }
.ui .title small { font-size: 13px; opacity: .65; letter-spacing: .08em; }
.ui .meter { display: block; margin-top: 1px; font-size: 14px; white-space: nowrap; letter-spacing: .05em; font-variant-numeric: tabular-nums; }
.ui .count { display: block; font-size: 12px; opacity: .6; letter-spacing: .05em; }
.ui svg.thread { display: block; width: 100%; height: 12px; margin: 2px 0 0; overflow: visible; }
.ui .hint { position: absolute; left: 50%; bottom: 22px; transform: translateX(-50%); padding: 11px 24px; border-radius: 8px; font-size: 15px; letter-spacing: .07em; white-space: nowrap; transition: opacity .35s; --st: rgba(47,74,122,.5); }
.ui .hint.off { opacity: 0; }
.ui .buttons { position: absolute; right: 14px; top: 14px; display: flex; gap: 9px; }
.ui button { pointer-events: auto; font: inherit; font-size: 14px; color: var(--ink); border: 0; border-radius: 7px; padding: 10px 17px; cursor: pointer; letter-spacing: .08em; --st: rgba(59,51,48,.35); transition: transform .12s; }
.ui button:hover { transform: translateY(-1px); }
.ui button:active { transform: translateY(1px); }
.ui button.on { --st: rgba(255,255,255,.75); background-color: var(--indigo); color: #fbf5e8; }
.ui .toast { position: absolute; left: 50%; top: max(13%, 76px); transform: translate(-50%, -50%) scale(.8); padding: 22px 42px; border-radius: 12px; font-size: 26px; letter-spacing: .14em; text-align: center; white-space: nowrap; opacity: 0; transition: opacity .35s, transform .5s cubic-bezier(.2,1.6,.4,1); }
.ui .toast small { display: block; font-size: 14px; opacity: .65; margin-top: 6px; letter-spacing: .08em; }
.ui .toast.show { opacity: 1; transform: translate(-50%, -50%) scale(1); }
.ui button.toggle:not(.on) { color: rgba(59,51,48,.6); text-decoration: line-through; text-decoration-color: var(--rose); text-decoration-thickness: 2px; }
.ui .mini { display: none; }
body.tall .ui .mini { display: block; position: absolute; right: 10px; top: 58px; width: 124px; padding: 8px; border-radius: 7px; transition: opacity .35s; --st: rgba(47,74,122,.45); }
.ui .mini.off { opacity: 0; }
.ui .mini canvas { display: block; width: 100%; image-rendering: auto; border-radius: 2px; }
.ui .mini i { position: absolute; box-sizing: border-box; }
.ui .mini .frame { top: 0; bottom: 0; border: 1.5px solid rgba(59,51,48,.6); border-radius: 3px; }
.ui .mini .dot { width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 50%; background: #62b89c; border: 1.5px solid #fff; box-shadow: 0 1px 2px rgba(0,0,0,.35); }
.ui .arrow { position: absolute; width: 26px; height: 44px; margin-top: -22px; opacity: 0; transition: opacity .3s; }
.ui .arrow.on { opacity: 1; animation: nudge .9s ease-in-out infinite; }
.ui .arrow.left { left: 7px; --d: -5px; } .ui .arrow.left svg { transform: scaleX(-1); } .ui .arrow.right { right: 7px; --d: 5px; }
.ui .arrow path { fill: none; stroke: #e0a21c; stroke-width: 6; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 8.5 7; filter: drop-shadow(0 1px 1px rgba(70,45,10,.6)); }
@keyframes nudge { 50% { transform: translateX(var(--d)); } }
body.shot .ui { display: none; }
@media (max-width: 640px) {
  .ui .title { left: 10px; top: 10px; padding: 8px 15px 8px; width: 170px; }
  .ui .title b { font-size: 19px; }
  .ui .meter { font-size: 13px; }
  .ui .buttons { right: 10px; top: 10px; gap: 7px; }
  .ui button { padding: 10px 13px; font-size: 13px; }
  .ui .hint { bottom: max(26px, env(safe-area-inset-bottom)); font-size: 14px; white-space: normal; width: max-content; max-width: 84vw; text-align: center; }
  .ui .toast { top: 27%; padding: 18px 26px; font-size: 21px; }
}
/* small and wide: the card must not lie on the cell */
@media (min-aspect-ratio: 1/1) and (max-width: 1100px), (min-aspect-ratio: 1/1) and (max-height: 560px) {
  .ui .title { left: 8px; top: 7px; padding: 6px 11px 5px; width: 134px; }
  .ui .title a { font-size: 0; } .ui .title a::before { content: "←"; font-size: 13px; }
  .ui .title small, .ui .count { display: none; }
  .ui .title .top { position: absolute; right: 11px; top: 7px; }
  .ui .title b { font-size: 16px; } .ui .meter { font-size: 12px; margin-top: 0; letter-spacing: .02em; }
  .ui svg.thread { height: 9px; }
  .ui .buttons { right: 10px; top: 8px; } .ui button { padding: 8px 12px; font-size: 12px; }
  .ui .hint { bottom: 8px; padding: 8px 18px; font-size: 13px; }
}
`;

const LEN = 152;

export class UI {
  constructor({ title, subtitle, home = '../../', buttons }) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    const root = this.root = document.createElement('div');
    root.className = 'ui';
    // the bar: a pencil guide line, stitches sewn so far, and the needle leading the thread
    root.innerHTML = `
      <div class="title patch"><div class="top"><a href="${home}">← 游戏玩法</a><span class="count"></span></div>
        <div class="name"><b>${title}</b><small>${subtitle}</small></div>
        <span class="meter"></span>
        <svg class="thread" viewBox="0 0 ${LEN} 14" preserveAspectRatio="none">
          <line x1="1" y1="8" x2="${LEN - 1}" y2="8" stroke="rgba(59,51,48,.28)" stroke-width="1" stroke-dasharray="1.5 3"/>
          <g class="sewn"></g>
          <g class="needle"><path d="M-13 5.4 L0 8 L-13 6.6 Z" fill="#8d9499" stroke="#6d7478" stroke-width=".4"/></g>
        </svg></div>
      <div class="buttons"></div>
      <div class="hint patch off"></div>
      <div class="toast patch"></div>`;
    document.body.appendChild(root);
    this.$ = (s) => root.querySelector(s);
    const sewn = this.$('.sewn');
    this.stitches = [];
    for (let x = 2; x < LEN - 6; x += 8.6) {
      const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      for (const [k, v] of Object.entries({ x1: x, y1: 8, x2: x + 5.6, y2: 8, stroke: '#c94f6d', 'stroke-width': 2.6, 'stroke-linecap': 'round' })) l.setAttribute(k, v);
      l.style.opacity = 0;
      sewn.appendChild(l);
      this.stitches.push(l);
    }
    for (const b of buttons) {
      const el = document.createElement('button');
      el.className = 'patch';
      el.textContent = b.label;
      if (b.toggle) { el.classList.add('toggle'); el.classList.toggle('on', b.on); }
      el.addEventListener('click', () => { if (b.toggle) b.onClick(el.classList.toggle('on')); else b.onClick(); el.blur(); });
      this.$('.buttons').appendChild(el);
    }
    this.shown = -1;
  }

  _text(sel, t) { const el = this.$(sel); if (el.textContent !== t) el.textContent = t; }

  hint(t) {
    const el = this.$('.hint');
    el.classList.toggle('off', !t);
    if (t) this._text('.hint', t);
  }

  meter(t, count) { this._text('.meter', t); this._text('.count', count); }

  /** Big centred message that goes away by itself. */
  toast(text, sub = '', ms = 3400) {
    const el = this.$('.toast');
    el.textContent = text;
    const s = document.createElement('small');
    s.textContent = sub;
    el.append(s);
    el.classList.add('show');
    clearTimeout(this._tt);
    this._tt = setTimeout(() => el.classList.remove('show'), ms);
  }
  hideToast() { clearTimeout(this._tt); this.$('.toast').classList.remove('show'); }

  progress(k) {
    const v = Math.round(k * 200) / 200;
    if (v === this.shown) return;
    this.shown = v;
    const n = this.stitches.length;
    this.stitches.forEach((l, i) => { l.style.opacity = v * n > i + 0.35 ? 1 : 0; });
    this.$('.needle').setAttribute('transform', `translate(${Math.min(LEN, 12 + v * (LEN - 14))} 0)`);
  }
}
