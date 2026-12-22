// Quiet overlay: a translucent title card, three tool buttons, one hint line. Nothing in the middle
// of the picture except the closing message.

const ICON = {
  knife: '<svg viewBox="0 0 24 24"><path d="M3 15.5h12V9.2c-5 .2-9.500 2.300-12 6.300Z"/><path d="M15.500 10.200 21 7.600l.8 1.900-6.300 2.900Z"/></svg>',
  wave: '<svg viewBox="0 0 24 24"><path d="M3 9h12v5.500c-1 0-1 1.500-2 1.500s-1-1.500-2-1.500-1 1.500-2 1.500-1-1.500-2-1.500-1 1.500-2 1.500-1-1.500-2-1.500Z"/><path d="M15.500 10.200 21 7.600l.8 1.900-6.300 2.900Z"/></svg>',
  press: '<svg viewBox="0 0 24 24"><rect x="4" y="13" width="16" height="3.200" rx="1.400"/><rect x="10.700" y="7.500" width="2.600" height="6" /><circle cx="12" cy="6.500" r="2.600"/></svg>',
};

const CSS = `
.ui { --ink: #6b5a60; --accent: #ee8fa8; position: fixed; inset: 0; pointer-events: none; color: var(--ink); user-select: none; -webkit-user-select: none;
  font-family: "PingFang SC", "HarmonyOS Sans SC", "Noto Sans CJK SC", "Noto Sans SC", "Microsoft YaHei", system-ui, sans-serif; -webkit-tap-highlight-color: transparent; }
.ui .title { position: absolute; left: 20px; top: 18px; padding: 10px 16px 11px; border-radius: 16px; background: rgba(255,255,255,.38); line-height: 1.45; }
.ui .title a { pointer-events: auto; color: inherit; opacity: .55; font-size: 12px; text-decoration: none; }
.ui .title a:hover { opacity: 1; }
.ui .title h1 { margin: 2px 0 0; font-size: 20px; font-weight: 600; letter-spacing: .14em; }
.ui .title h1 small { font-size: 12px; font-weight: 400; letter-spacing: .08em; opacity: .6; margin-left: 6px; }
.ui .meter { display: block; margin-top: 3px; font-size: 13px; opacity: .85; font-variant-numeric: tabular-nums; }
.ui .dots { display: flex; gap: 5px; margin-top: 7px; }
.ui .dots i { width: 9px; height: 9px; border-radius: 3px; background: rgba(120,100,110,.14); transition: background .4s, transform .4s; }
.ui .dots i.now { transform: scale(1.25); }
.ui .hint { position: absolute; left: 50%; bottom: 24px; transform: translateX(-50%); padding: 8px 18px; border-radius: 99px; background: rgba(255,255,255,.42); font-size: 14px; letter-spacing: .04em; white-space: nowrap; transition: opacity .4s; }
.ui .hint.off { opacity: 0; }
.ui button { pointer-events: auto; font: inherit; color: var(--ink); border: 0; background: rgba(255,255,255,.42); cursor: pointer; transition: background .2s, color .2s, transform .15s; touch-action: manipulation; }
.ui button:hover { background: rgba(255,255,255,.75); }
.ui button:active { transform: scale(.95); }
.ui button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.ui .sys { position: absolute; right: 20px; top: 18px; display: flex; gap: 8px; }
.ui .sys button { font-size: 13px; border-radius: 99px; padding: 7px 14px; }
.ui .sys button.off { opacity: .55; text-decoration: line-through; }
.ui .tools { position: absolute; right: 20px; top: 50%; transform: translateY(-50%); display: flex; flex-direction: column; gap: 8px; }
.ui .tools button { width: 66px; padding: 9px 0 8px; border-radius: 16px; font-size: 12px; line-height: 1.3; }
.ui .tools svg { display: block; width: 26px; height: 26px; margin: 0 auto 2px; fill: currentColor; }
.ui .tools button.on { background: var(--accent); color: #fff; transition: transform .15s; } /* follows the block at once */
.ui .tools button.want:not(.on) { box-shadow: 0 0 0 2px var(--accent); }
.ui .toast { position: absolute; left: 50%; top: 24%; transform: translate(-50%, -50%) scale(.92); text-align: center; padding: 18px 34px; border-radius: 22px; background: rgba(255,255,255,.62); opacity: 0; transition: opacity .45s, transform .5s cubic-bezier(.2,1.4,.4,1); }
.ui .toast b { display: block; font-size: 26px; font-weight: 600; letter-spacing: .18em; margin-right: -.18em; }
.ui .toast span { display: block; font-size: 13px; opacity: .7; margin-top: 4px; }
.ui .toast button { margin-top: 12px; padding: 8px 20px; border-radius: 99px; font-size: 14px; background: var(--accent); color: #fff; }
.ui .toast button:hover { background: var(--accent); filter: brightness(1.06); }
.ui .toast.show { opacity: 1; transform: translate(-50%, -50%) scale(1); }
.ui .toast:not(.show) button { pointer-events: none; }
/* while there is sand to look at, the message is one line at the very top */
.ui .toast.slim { top: 18px; padding: 9px 22px; border-radius: 99px; white-space: nowrap; transform: translate(-50%, -14px); }
.ui .toast.slim b { display: inline; font-size: 17px; letter-spacing: .12em; margin: 0; }
.ui .toast.slim span { display: inline; margin: 0 0 0 10px; }
.ui .toast.slim.show { transform: translate(-50%, 0); }
canvas { cursor: grab; } body.held canvas { cursor: grabbing; }
body.shot .ui { display: none; }
@media (max-width: 640px) and (orientation: portrait) {
  .ui .title { left: 12px; top: 12px; padding: 7px 12px 8px; }
  .ui .title h1 { font-size: 17px; }
  .ui .sys { right: 12px; top: 12px; }
  .ui .sys button { padding: 7px 12px; }
  .ui .tools { right: auto; left: 50%; top: auto; bottom: 18px; transform: translateX(-50%); flex-direction: row; }
  .ui .tools button { width: 72px; padding: 7px 0 6px; }
  .ui .tools svg { width: 22px; height: 22px; }
  .ui .hint { bottom: 94px; font-size: 13px; }
  .ui .toast { top: 26%; padding: 14px 26px; white-space: nowrap; }
  .ui .toast.slim { top: 126px; }
}
`;

export class UI {
  /** on: { tool(name), sound(on), reset() } */
  constructor(on, home = '../../') {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const root = this.root = document.createElement('div'); root.className = 'ui';
    root.innerHTML = `
      <div class="title"><a href="${home}">← 游戏玩法</a><h1>切沙<small>摄影棚</small></h1><span class="meter"></span><div class="dots"></div></div>
      <div class="sys"><button data-k="sound" aria-pressed="true">声音</button><button data-k="reset">重来</button></div>
      <div class="tools"><button data-t="knife">${ICON.knife}直刀</button><button data-t="wave">${ICON.wave}波浪刀</button><button data-t="press">${ICON.press}压板</button></div>
      <div class="hint"></div>
      <div class="toast" role="status"><b></b><span></span><button data-k="again">再来一盘</button></div>`;
    document.body.appendChild(root);
    const $ = (s) => root.querySelector(s);
    this.el = { meter: $('.meter'), hint: $('.hint'), toast: $('.toast'), dots: $('.dots'), sound: $('[data-k=sound]') };
    this.tools = Object.fromEntries([...root.querySelectorAll('[data-t]')].map((b) => [b.dataset.t, b]));
    for (const [k, b] of Object.entries(this.tools)) b.addEventListener('click', () => { on.tool(k); b.blur(); });
    let sound = true;
    this.toggleSound = () => { sound = !sound; this.el.sound.classList.toggle('off', !sound); this.el.sound.setAttribute('aria-pressed', sound); on.sound(sound); };
    this.el.sound.addEventListener('click', () => { this.toggleSound(); this.el.sound.blur(); });
    for (const k of ['reset', 'again']) $(`[data-k=${k}]`).addEventListener('click', (e) => { on.reset(); e.currentTarget.blur(); });
  }
  _text(el, s) { if (el.textContent !== s) el.textContent = s; }
  meter(s) { this._text(this.el.meter, s); }
  hint(s) { if (s) this._text(this.el.hint, s); this.el.hint.classList.toggle('off', !s); }
  accent(css) { if (this._acc !== css) { this._acc = css; this.root.style.setProperty('--accent', css); } }
  tool(name, want) { for (const [k, b] of Object.entries(this.tools)) { b.classList.toggle('on', k === name); b.classList.toggle('want', k === want); } }
  /** One square per block, filled with its colour once it is done. */
  dots(colors, done, now) {
    const d = this.el.dots, key = `${colors.join()}|${done}|${now}`;
    if (this._dots === key) return; this._dots = key;
    while (d.children.length < colors.length) d.appendChild(document.createElement('i'));
    [...d.children].forEach((e, i) => { e.style.background = i < done || i === now ? colors[i] : ''; e.style.opacity = i === now ? 0.75 : 1; e.classList.toggle('now', i === now); });
  }
  toast(title, sub, again = false) {
    const t = this.el.toast; t.children[0].textContent = title; t.children[1].textContent = sub; t.children[2].style.display = again ? '' : 'none';
    t.classList.toggle('slim', !again); t.classList.add('show');
  }
  hideToast() { this.el.toast.classList.remove('show'); }
}
