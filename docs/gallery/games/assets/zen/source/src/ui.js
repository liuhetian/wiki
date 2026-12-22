// Text laid straight on the paper: no cards, no fills, thin rules only.
const CSS = `
.ui { position: fixed; inset: 0; pointer-events: none; color: #1c1b1a; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent;
  font-family: "Noto Serif SC", "Noto Serif CJK SC", "Source Han Serif SC", "Songti SC", "STSong", "SimSun", serif; }
.ui .title, .ui .hint, .ui .toast { text-shadow: 0 0 5px #f3efe6, 0 0 5px #f3efe6, 0 0 12px #f3efe6; } /* invisible on bare paper, readable over a stone */
.ui .title { position: absolute; left: 30px; top: 24px; line-height: 1.5; }
.ui .title a { pointer-events: auto; color: #8f8b82; font-size: 12px; text-decoration: none; letter-spacing: 0.12em; }
.ui .title a:hover { color: #1c1b1a; }
.ui .title h1 { margin: 8px 0 0; font-size: 30px; font-weight: 600; letter-spacing: 0.26em; line-height: 1.25; }
.ui .title small { display: block; font-size: 14px; color: #55524c; letter-spacing: 0.5em; }
.ui .meter { display: block; margin-top: 10px; font-size: 13px; color: #55524c; letter-spacing: 0.14em; font-variant-numeric: tabular-nums; }
.ui .bar { width: 132px; height: 5px; margin-top: 7px; }
.ui .bar svg { display: block; overflow: visible; }
.ui .bar { transition: opacity 1.6s; }
.ui.done .bar { opacity: 0; } /* nothing left to count: leave the picture alone */
.ui .hint { position: absolute; left: 50%; bottom: 30px; transform: translateX(-50%); font-size: 15px; letter-spacing: 0.34em; text-indent: 0.34em; color: #55524c; white-space: nowrap; opacity: 0; transition: opacity 1.1s; }
.ui .hint.show { opacity: 1; transition-duration: 0.5s; }
.ui .buttons { position: absolute; right: 28px; top: 28px; display: flex; gap: 9px; }
.ui button { pointer-events: auto; font: inherit; font-size: 13px; line-height: 1; color: #55524c; background: rgba(243, 239, 230, 0.66); border: 1px solid #8f8b82; border-radius: 1px; padding: 9px 10px 9px 13px; letter-spacing: 0.22em; cursor: pointer; transition: color 0.2s, border-color 0.2s, background-color 0.2s; }
@media (hover: hover) { .ui button:hover { color: #1c1b1a; border-color: #1c1b1a; } }
.ui button:active { background: #e4e0d6; }
.ui button.on { color: #f3efe6; background: #55524c; border-color: #55524c; }
.ui button.off { color: #b9b4a8; border-color: #b9b4a8; text-decoration: line-through; }
.ui button:focus-visible, .ui a:focus-visible { outline: 1px solid #1c1b1a; outline-offset: 2px; } /* the browser's ring would be blue */
.ui button:disabled { color: #b9b4a8; border-color: #b9b4a8; cursor: default; }
.ui .toast { position: absolute; left: 50%; bottom: 26px; transform: translateX(-50%); text-align: center; font-size: 21px; letter-spacing: 0.42em; text-indent: 0.42em; opacity: 0; transition: opacity 1.4s; white-space: nowrap; }
.ui .toast small { display: block; margin-top: 6px; font-size: 13px; letter-spacing: 0.16em; text-indent: 0.16em; color: #55524c; }
.ui .toast.show { opacity: 1; }
body.shot .ui { display: none; }
@media (max-width: 720px) {
  .ui .title { left: 18px; top: 14px; }
  .ui .title h1 { font-size: 22px; margin-top: 4px; }
  .ui .title small { display: inline; font-size: 12px; letter-spacing: 0.4em; }
  .ui .meter { font-size: 12px; margin-top: 4px; }
  .ui .buttons { right: 0; left: 0; top: auto; bottom: calc(18px + env(safe-area-inset-bottom)); gap: 6px; justify-content: center; }
  .ui button { padding: 11px 7px 11px 9px; font-size: 13px; letter-spacing: 0.12em; }
  .ui .hint { bottom: calc(72px + env(safe-area-inset-bottom)); font-size: 14px; }
  .ui .toast { bottom: calc(66px + env(safe-area-inset-bottom)); font-size: 18px; }
  .ui .toast small { font-size: 12px; letter-spacing: 0.08em; text-indent: 0.08em; }
}
@media (max-height: 480px) and (min-width: 560px) { /* a phone on its side: the free paper is left and right, not above */
  .ui .title { left: 18px; top: 12px; }
  .ui .title h1 { font-size: 21px; margin-top: 2px; letter-spacing: 0.18em; }
  .ui .title small { font-size: 12px; }
  .ui .meter { font-size: 12px; margin-top: 4px; }
  .ui .bar, .ui .bar svg { width: 104px; }
  .ui .buttons { flex-direction: column; left: auto; bottom: auto; top: 14px; right: 18px; gap: 7px; }
  .ui button { padding: 8px 7px 8px 10px; }
  .ui .hint { bottom: 8px; font-size: 13px; }
  .ui .toast { left: auto; right: 18px; bottom: 14px; transform: none; text-align: right; font-size: 17px; white-space: normal; width: 132px; letter-spacing: 0.2em; text-indent: 0; }
  .ui .toast small { font-size: 11px; line-height: 1.6; letter-spacing: 0.04em; text-indent: 0; }
}`;

export class UI {
  /** buttons: [{ key, label, title?, onClick }] */
  constructor({ title, subtitle, buttons, home = '../../' }) {
    const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
    const root = this.root = document.createElement('div');
    root.className = 'ui';
    root.innerHTML = `<div class="title"><a href="${home}">← 游戏玩法</a><h1></h1><small></small><span class="meter"></span>
      <div class="bar"><svg width="132" height="5" viewBox="0 0 132 5" preserveAspectRatio="none"><path d="M0 2.5 Q33 1.6 66 2.6 T132 2.3" fill="none" stroke="#b9b4a8" stroke-width="1"/><path class="fill" d="M0 2.5 Q33 1.6 66 2.6 T132 2.3" fill="none" stroke="#1c1b1a" stroke-width="2.6" stroke-linecap="round" pathLength="100" stroke-dasharray="0 200"/></svg></div></div>
      <div class="buttons"></div><div class="hint"></div><div class="toast"></div>`;
    root.querySelector('h1').textContent = title;
    root.querySelector('small').textContent = subtitle;
    this.meterEl = root.querySelector('.meter'); this.hintEl = root.querySelector('.hint'); this.toastEl = root.querySelector('.toast'); this.fill = root.querySelector('.fill');
    this.btn = {};
    for (const b of buttons) {
      const el = document.createElement('button');
      el.type = 'button'; el.textContent = b.label; if (b.title) el.title = b.title;
      el.addEventListener('click', () => { b.onClick(); el.blur(); });
      root.querySelector('.buttons').appendChild(el);
      this.btn[b.key] = el;
    }
    document.body.appendChild(root);
    this.left = 0; this.k = -1;
  }

  /** Shown for `s` seconds, then fades by itself. */
  hint(text, s = 5) { this.hintEl.textContent = text; this.hintEl.classList.add('show'); this.left = s; }
  hideHint() { this.left = 0; this.hintEl.classList.remove('show'); }
  meter(text) { if (this.meterEl.textContent !== text) this.meterEl.textContent = text; }
  progress(k) { k = Math.round(k * 500) / 5; if (k !== this.k) { this.k = k; this.fill.setAttribute('stroke-dasharray', `${k} 200`); this.fill.style.visibility = k > 0.3 ? '' : 'hidden'; } }
  toast(text, sub) { this.toastEl.textContent = text; const s = document.createElement('small'); s.textContent = sub; this.toastEl.appendChild(s); this.toastEl.classList.add('show'); this.hideHint(); this.toastLeft = 9; }
  hideToast() { this.toastLeft = 0; this.toastEl.classList.remove('show'); }
  set(key, { on, off, disabled }) { const e = this.btn[key]; if (on != null) e.classList.toggle('on', on); if (off != null) e.classList.toggle('off', off); if (disabled != null) e.disabled = disabled; }

  update(dt) {
    if (this.left > 0 && (this.left -= dt) <= 0) this.hintEl.classList.remove('show');
    if (this.toastLeft > 0 && (this.toastLeft -= dt) <= 0) this.toastEl.classList.remove('show');
  }
}
