// DOM overlay in the toy's own look: painted wooden blocks on a pale board.
const CSS = `
:root { --ink: #4b3a2a; --board: #f3e4c6; --edge: #cfae7a; --red: #d94a3a; --blue: #3f6fb5; --yellow: #f2c230; --green: #5fa868; }
.ui { position: fixed; inset: 0; pointer-events: none; font-family: "PingFang SC", "HarmonyOS Sans SC", "MiSans", "Noto Sans CJK SC", "Noto Sans SC", "Microsoft YaHei", sans-serif; color: var(--ink); user-select: none; -webkit-user-select: none; }
.ui .title { position: absolute; left: 16px; top: 16px; padding: 9px 18px 11px 16px; border-radius: 14px; background: linear-gradient(#f8ecd2, #efdcb8); box-shadow: 0 4px 0 #cda972, 0 8px 18px rgba(96, 62, 24, 0.22), inset 0 1px 0 #fff8e8; }
.ui .title a { pointer-events: auto; display: block; color: #8f7350; font-size: 12px; text-decoration: none; line-height: 1.5; }
.ui .title a:hover { color: var(--red); }
.ui .title b { font-size: 23px; font-weight: 800; letter-spacing: 0.1em; line-height: 1.25; }
.ui .title small { margin-left: 4px; font-size: 13px; font-weight: 500; color: #8f7350; letter-spacing: 0.06em; }
.ui .meter { display: block; margin-top: 3px; font-size: 13px; font-weight: 600; color: var(--blue); font-variant-numeric: tabular-nums; letter-spacing: 0.03em; }
.ui .hint { position: absolute; left: 50%; bottom: 26px; transform: translateX(-50%); display: flex; align-items: center; gap: 10px; padding: 11px 22px 12px; border-radius: 14px; background: linear-gradient(#f8ecd2, #efdcb8); box-shadow: 0 4px 0 #cda972, 0 8px 18px rgba(96, 62, 24, 0.22), inset 0 1px 0 #fff8e8; font-size: 15px; font-weight: 600; letter-spacing: 0.04em; white-space: nowrap; transition: opacity 0.25s, transform 0.25s; }
.ui .hint::before { content: ""; flex: none; width: 11px; height: 11px; border-radius: 3px; background: var(--dot, var(--yellow)); box-shadow: 0 2px 0 rgba(0, 0, 0, 0.18); }
.ui .hint.off { opacity: 0; transform: translateX(-50%) translateY(8px); transition: none; }
.ui .hint.dim { opacity: 0.28; }
.ui .word { position: absolute; left: 0; top: 0; padding: 6px 12px 7px; border-radius: 10px; background: #fff6e2; border: 2px solid var(--red); color: #a23226; font-size: 14px; font-weight: 700; letter-spacing: 0.04em; white-space: nowrap; box-shadow: 0 5px 12px rgba(96, 62, 24, 0.28); opacity: 0; transition: opacity 0.22s; will-change: transform; }
.ui .word.on { opacity: 1; transition: none; }
.ui .buttons { position: absolute; right: 16px; top: 16px; display: flex; gap: 10px; }
.ui button { pointer-events: auto; font: inherit; font-size: 14px; font-weight: 700; letter-spacing: 0.06em; color: #fff9ec; border: 0; border-radius: 11px; padding: 9px 15px 10px; cursor: pointer; background: var(--c); box-shadow: 0 4px 0 var(--d), 0 7px 14px rgba(96, 62, 24, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.35); transition: transform 0.08s, box-shadow 0.08s, opacity 0.25s, filter 0.2s; touch-action: manipulation; }
.ui button:hover { filter: brightness(1.06); }
.ui button:active { transform: translateY(3px); box-shadow: 0 1px 0 var(--d), 0 3px 6px rgba(96, 62, 24, 0.25); }
.ui button:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
.ui button:disabled { opacity: 0.45; cursor: default; filter: saturate(0.5); transition: none; }
.ui button.off { background: #b9a688; box-shadow: 0 4px 0 #937f60, 0 7px 14px rgba(96, 62, 24, 0.25); }
.ui button[data-k=auto] { --c: var(--green); --d: #417a4a; }
.ui button[data-k=undo] { --c: var(--blue); --d: #2b5087; }
.ui button[data-k=sound] { --c: var(--yellow); --d: #c0931a; color: #5a4210; }
.ui button[data-k=reset] { --c: var(--red); --d: #a23226; }
.ui .hand { position: absolute; left: 0; top: 0; width: 46px; height: 46px; margin: -6px 0 0 -14px; opacity: 0; transition: opacity 0.3s; filter: drop-shadow(0 4px 4px rgba(96, 62, 24, 0.35)); will-change: transform; }
body.shot .ui { display: none; }
@media (max-width: 640px) {
  .ui .title { left: 10px; top: 10px; padding: 7px 13px 9px 12px; }
  .ui .title b { font-size: 19px; }
  .ui .title small { font-size: 12px; }
  .ui .meter { font-size: 12px; }
  .ui .buttons { display: contents; }
  .ui button { position: absolute; font-size: 13px; padding: 9px 12px 10px; }
  .ui button[data-k=reset] { right: 10px; top: 10px; }
  .ui button[data-k=sound] { right: 70px; top: 10px; }
  .ui button[data-k=auto] { left: 12px; bottom: calc(18px + env(safe-area-inset-bottom)); font-size: 15px; padding: 12px 17px 13px; }
  .ui button[data-k=undo] { right: 12px; bottom: calc(18px + env(safe-area-inset-bottom)); font-size: 15px; padding: 12px 17px 13px; }
  .ui .hint { bottom: calc(84px + env(safe-area-inset-bottom)); font-size: 14px; padding: 9px 15px 10px; max-width: calc(100vw - 40px); box-sizing: border-box; }
}
@media (max-height: 480px) {
  .ui .title { left: 10px; top: 8px; padding: 5px 12px 7px; }
  .ui .title a { display: none; }
  .ui .title b { font-size: 17px; }
  .ui .title small { font-size: 11px; }
  .ui .meter { font-size: 11px; margin-top: 0; }
  .ui .buttons { right: 10px; top: 8px; gap: 7px; }
  .ui button { font-size: 12px; padding: 6px 10px 7px; border-radius: 9px; }
  .ui .hint { bottom: 12px; font-size: 13px; padding: 7px 14px 8px; }
}
`;

const HAND = '<svg class="hand" viewBox="0 0 46 46" fill="none"><path d="M14 6.5c0-2 1.500-3.500 3.400-3.500s3.400 1.500 3.400 3.500v13l1.700-.2c1.200-1.500 3.800-1.500 4.900.2 1.300-1.100 3.700-.9 4.600.8 1.800-.9 4.600.1 4.600 2.900v7.600C36.600 38 32 43 25.700 43c-5 0-8-2.100-10.500-6.200l-5.700-9.300c-1-1.700-.6-3.300.8-4.200 1.200-.8 2.700-.5 3.700.6z" fill="#fff9ec" stroke="#4b3a2a" stroke-width="2.200" stroke-linejoin="round"/></svg>';

export class UI {
  constructor({ title, subtitle, buttons, home = '../../' }) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    const root = this.root = document.createElement('div');
    root.className = 'ui';
    root.innerHTML = `<div class="title"><a href="${home}">← 游戏玩法</a><b></b> <small></small><span class="meter"></span></div><div class="buttons"></div><div class="hint off"></div><div class="word"></div>${HAND}`;
    root.querySelector('b').textContent = title;
    root.querySelector('small').textContent = subtitle;
    document.body.appendChild(root);
    this.hintEl = root.querySelector('.hint');
    this.meterEl = root.querySelector('.meter');
    this.handEl = root.querySelector('.hand');
    this.wordEl = root.querySelector('.word');
    this.btn = {};
    for (const b of buttons) {
      const el = document.createElement('button');
      el.dataset.k = b.key;
      el.textContent = b.label;
      el.addEventListener('click', () => { if (b.toggle) b.onClick(!el.classList.toggle('off')); else b.onClick(); el.blur(); });
      root.querySelector('.buttons').appendChild(el);
      this.btn[b.key] = el;
    }
  }
  hint(text, color = 'var(--yellow)') {
    if (this.text === text) return;
    this.text = text;
    this.hintEl.classList.toggle('off', !text);
    if (text) { this.hintEl.textContent = text; this.hintEl.style.setProperty('--dot', color); }
  }
  /** See-through while something in play lies underneath it. */
  dim(points) {
    const b = this.text && points.length ? this.hintEl.getBoundingClientRect() : null;
    this.hintEl.classList.toggle('dim', !!b && points.some((p) => p.x > b.left - 30 && p.x < b.right + 30 && p.y > b.top - 30 && p.y < b.bottom + 30));
  }
  /** A few words beside the pointer (above the finger); null takes them away. */
  word(w) {
    const el = this.wordEl;
    el.classList.toggle('on', !!w);
    if (!w) return;
    if (this.said !== w.text) { this.said = w.text; el.textContent = w.text; this.wide = el.offsetWidth; }
    const up = w.touch ? 124 : 92, x = Math.min(innerWidth - this.wide - 8, Math.max(8, w.x - this.wide / 2)), y = w.y - up < 8 ? w.y + 26 : w.y - up;
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }
  meter(text) { if (this.meterEl.textContent !== text) this.meterEl.textContent = text; }
  enable(key, on) { if (this.btn[key].disabled === on) this.btn[key].disabled = !on; }
  hand(x, y, alpha) {
    this.handEl.style.opacity = alpha;
    if (alpha > 0) this.handEl.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }
}
