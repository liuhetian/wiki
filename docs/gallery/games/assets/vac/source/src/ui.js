// DOM overlay in the toy's night look: title card, hint line, buttons, toast, touch stick.

const CSS = `
:root { --accent: #3df0ff; }
.ui { position: fixed; inset: 0; pointer-events: none; font-family: "PingFang SC", "Microsoft YaHei", "Noto Sans SC", "Noto Sans CJK SC", system-ui, sans-serif; color: #e9ecf8; user-select: none; -webkit-user-select: none; transition: --accent 1s; }
.ui .title { position: absolute; left: 16px; top: 16px; padding: 10px 16px 12px; border-radius: 14px; background: rgba(13, 15, 26, 0.62); border: 1px solid color-mix(in srgb, var(--accent) 34%, transparent); box-shadow: 0 0 18px color-mix(in srgb, var(--accent) 14%, transparent), inset 0 0 14px color-mix(in srgb, var(--accent) 6%, transparent); -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); min-width: 168px; }
.ui .title a { pointer-events: auto; color: #e9ecf8; opacity: 0.5; font-size: 12px; text-decoration: none; letter-spacing: 0.04em; }
.ui .title a:hover { opacity: 1; }
.ui .title h1 { margin: 4px 0 0; font-size: 20px; font-weight: 600; letter-spacing: 0.12em; line-height: 1.35; text-shadow: 0 0 12px color-mix(in srgb, var(--accent) 60%, transparent); }
.ui .title h1 small { font-size: 12px; font-weight: 400; letter-spacing: 0.3em; margin-left: 8px; color: var(--accent); }
.ui .meter { display: block; margin-top: 5px; font-size: 13px; letter-spacing: 0.04em; opacity: 0.86; font-variant-numeric: tabular-nums; }
.ui .bar { position: relative; height: 3px; margin-top: 8px; border-radius: 2px; background: rgba(233, 236, 248, 0.13); }
.ui .bar i { position: absolute; left: 0; top: 0; bottom: 0; width: 0; border-radius: 2px; background: var(--accent); box-shadow: 0 0 8px var(--accent); }
.ui .bar b { position: absolute; left: 90%; top: -3px; width: 1px; height: 9px; background: rgba(233, 236, 248, 0.5); }
.ui .hint { position: absolute; left: 50%; bottom: 26px; transform: translateX(-50%); padding: 9px 20px; border-radius: 999px; background: rgba(13, 15, 26, 0.62); border: 1px solid rgba(233, 236, 248, 0.14); font-size: 14px; letter-spacing: 0.06em; white-space: nowrap; transition: opacity 0.35s; -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); }
.ui .hint:empty { opacity: 0; }
.ui .hint.hot { border-color: var(--accent); color: #fff; box-shadow: 0 0 16px color-mix(in srgb, var(--accent) 40%, transparent); }
.ui .buttons { position: absolute; right: 16px; top: 16px; display: flex; gap: 8px; }
.ui button { pointer-events: auto; font: inherit; font-size: 13px; color: #e9ecf8; background: rgba(13, 15, 26, 0.62); border: 1px solid rgba(233, 236, 248, 0.2); border-radius: 999px; padding: 7px 15px; cursor: pointer; letter-spacing: 0.06em; -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); }
.ui button:hover { border-color: var(--accent); }
.ui button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.ui button.on { color: #0d0f1a; background: var(--accent); border-color: var(--accent); box-shadow: 0 0 14px color-mix(in srgb, var(--accent) 45%, transparent); }
.ui .toast { position: absolute; left: 50%; top: 62px; transform: translate(-50%, -50%) translateY(8px); font-size: 24px; letter-spacing: 0.3em; text-indent: 0.3em; opacity: 0; transition: opacity 0.5s, transform 0.6s; text-align: center; white-space: nowrap; text-shadow: 0 0 18px var(--accent), 0 0 4px rgba(13, 15, 26, 0.9); }
.ui .toast small { display: block; font-size: 13px; letter-spacing: 0.12em; text-indent: 0.12em; opacity: 0.75; margin-top: 8px; }
.ui .toast.show { opacity: 1; transform: translate(-50%, -50%); }
.ui .stick { position: absolute; width: 108px; height: 108px; margin: -54px 0 0 -54px; border-radius: 50%; border: 1.5px solid color-mix(in srgb, var(--accent) 55%, transparent); opacity: 0; transition: opacity 0.2s; }
.ui .stick i { position: absolute; left: 50%; top: 50%; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%; background: color-mix(in srgb, var(--accent) 24%, transparent); border: 1.5px solid var(--accent); box-shadow: 0 0 14px color-mix(in srgb, var(--accent) 50%, transparent); }
.ui .stick.show { opacity: 0.8; }
body.shot .ui { display: none; }
@media (max-height: 480px) {
  .ui .title { left: 10px; top: 10px; padding: 6px 12px 8px; min-width: 132px; }
  .ui .title h1 { font-size: 15px; margin-top: 1px; }
  .ui .title h1 small { font-size: 11px; }
  .ui .meter { font-size: 12px; margin-top: 2px; }
  .ui .hint { bottom: 12px; font-size: 13px; padding: 7px 16px; }
  .ui .toast { font-size: 19px; top: 40px; }
}
@media (max-width: 640px) {
  .ui .title { left: 10px; top: 10px; padding: 7px 12px 9px; min-width: 136px; }
  .ui .title h1 { font-size: 15px; margin-top: 2px; }
  .ui .title h1 small { font-size: 11px; margin-left: 5px; letter-spacing: 0.16em; }
  .ui .title a { font-size: 11px; }
  .ui .meter { font-size: 12px; margin-top: 3px; }
  .ui .buttons { right: 10px; top: 10px; flex-direction: column; align-items: flex-end; gap: 7px; }
  .ui button { padding: 7px 13px; }
  .ui .hint { bottom: max(18px, env(safe-area-inset-bottom)); font-size: 13px; max-width: 88vw; }
  .ui .toast { font-size: 20px; top: 158px; }
}
`;

export class UI {
  constructor({ title, subtitle, buttons = [], home = '../../' }) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    const root = document.createElement('div');
    root.className = 'ui';
    root.innerHTML = `
      <div class="title"><a href="${home}">← 游戏玩法</a><h1></h1><span class="meter"></span><div class="bar"><i></i><b></b></div></div>
      <div class="buttons"></div><div class="hint" role="status"></div><div class="toast"></div><div class="stick"><i></i></div>`;
    const h1 = root.querySelector('h1');
    h1.append(title);
    const s = document.createElement('small'); s.textContent = subtitle; h1.append(s);
    document.body.appendChild(root);
    this.root = root;
    for (const k of ['hint', 'meter', 'toast', 'stick']) this[`${k}El`] = root.querySelector(`.${k}`);
    this.fill = root.querySelector('.bar i');
    this.btn = {};
    for (const b of buttons) {
      const el = document.createElement('button');
      el.type = 'button';
      el.textContent = b.label;
      if (b.on) el.classList.add('on');
      if (b.toggle) el.setAttribute('aria-pressed', String(Boolean(b.on)));
      el.addEventListener('click', () => {
        if (b.toggle) { const on = el.classList.toggle('on'); el.setAttribute('aria-pressed', String(on)); b.onClick(on); } else b.onClick();
        el.blur();
      });
      root.querySelector('.buttons').appendChild(el);
      this.btn[b.key] = el;
    }
  }

  accent(css) { if (this._a !== css) { this._a = css; this.root.style.setProperty('--accent', css); } }
  hint(text, hot = false) {
    if (this._h === text + hot) return;
    this._h = text + hot;
    this.hintEl.textContent = text;
    this.hintEl.classList.toggle('hot', hot);
  }
  meter(text) { if (this._m !== text) { this._m = text; this.meterEl.textContent = text; } }
  progress(k) { const w = `${(Math.max(0, Math.min(1, k)) * 100).toFixed(1)}%`; if (this._p !== w) { this._p = w; this.fill.style.width = w; } }
  setButton(key, on) { this.btn[key]?.classList.toggle('on', on); this.btn[key]?.setAttribute('aria-pressed', String(on)); }
  toast(text, sub = '', ms = 2400) {
    this.toastEl.textContent = text;
    if (sub) { const s = document.createElement('small'); s.textContent = sub; this.toastEl.append(s); }
    this.toastEl.classList.add('show');
    clearTimeout(this._t);
    this._t = setTimeout(() => this.hideToast(), ms);
  }
  hideToast() { clearTimeout(this._t); this.toastEl.classList.remove('show'); }
  /** Touch stick ring at (x, y) with its knob offset by (dx, dy) pixels; null hides it. */
  stick(x, y, dx = 0, dy = 0) {
    if (x == null) { this.stickEl.classList.remove('show'); return; }
    this.stickEl.style.left = `${x}px`; this.stickEl.style.top = `${y}px`;
    this.stickEl.firstChild.style.transform = `translate(${dx}px, ${dy}px)`;
    this.stickEl.classList.add('show');
  }
}
