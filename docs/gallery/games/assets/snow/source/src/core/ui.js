// DOM overlay in the toy's own look: frosted dark-blue glass, ice-blue type, nothing warm.
const CSS = `
:root { --ice: #cfdcff; --dim: #8fa4d8; --glass: rgba(18, 27, 58, 0.62); --line: rgba(160, 186, 255, 0.22); }
.ui { position: fixed; inset: 0; pointer-events: none; color: var(--ice); user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent;
  font-family: "PingFang SC", "HarmonyOS Sans SC", "Noto Sans SC", "Noto Sans CJK SC", "Microsoft YaHei", system-ui, sans-serif; }
.ui .title { position: absolute; left: 16px; top: 16px; padding: 10px 16px 12px; background: var(--glass); border: 1px solid var(--line); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
  clip-path: polygon(0 0, 100% 0, 100% calc(100% - 14px), calc(100% - 14px) 100%, 0 100%); min-width: 178px; }
.ui .title a { pointer-events: auto; color: var(--dim); font-size: 12px; text-decoration: none; letter-spacing: 0.04em; }
.ui .title a:hover { color: #fff; }
.ui .title b { display: inline-block; font-size: 22px; font-weight: 700; letter-spacing: 0.14em; color: #f2f6ff; margin-top: 2px; }
.ui .title small { margin-left: 8px; font-size: 12px; color: var(--dim); letter-spacing: 0.12em; }
.ui .meter { display: block; margin-top: 5px; font-size: 13px; letter-spacing: 0.06em; color: var(--ice); font-variant-numeric: tabular-nums; }
.ui .buttons { position: absolute; right: 16px; top: 16px; display: flex; gap: 8px; }
.ui button { pointer-events: auto; font: inherit; font-size: 13px; color: var(--ice); background: var(--glass); border: 1px solid var(--line); padding: 8px 15px; cursor: pointer; letter-spacing: 0.1em; backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
  clip-path: polygon(0 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%); transition: background 0.15s, color 0.15s; }
.ui button:hover { background: rgba(60, 84, 158, 0.75); color: #fff; }
.ui button.on { background: rgba(168, 194, 255, 0.86); color: #16204a; }
.ui .hint { position: absolute; left: 50%; bottom: 26px; transform: translateX(-50%); padding: 10px 22px; font-size: 14px; letter-spacing: 0.08em; white-space: nowrap; background: var(--glass); border: 1px solid var(--line); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
  clip-path: polygon(9px 0, 100% 0, calc(100% - 9px) 100%, 0 100%); }
.ui .hint.pulse { animation: hp 0.45s ease-out; }
@keyframes hp { 0% { transform: translateX(-50%) translateY(8px); opacity: 0.2; } 100% { transform: translateX(-50%); opacity: 1; } }
.ui .hold { display: none; position: absolute; right: 18px; bottom: calc(24px + env(safe-area-inset-bottom)); width: 92px; height: 92px; padding: 0; border-radius: 50%; clip-path: none; font-size: 15px; line-height: 1.35; letter-spacing: 0.08em;
  background: rgba(168, 194, 255, 0.2); border: 2px solid rgba(190, 210, 255, 0.65); color: #f2f6ff; touch-action: none; }
.ui .hold.held { background: rgba(190, 210, 255, 0.82); color: #16204a; transform: scale(0.94); }
.ui.touch .hold { display: block; }
.ui .toast { position: absolute; left: 50%; top: 11%; transform: translate(-50%, -30%) skewX(-6deg); padding: 12px 34px; font-size: 24px; font-weight: 700; letter-spacing: 0.2em; color: #f2f6ff; text-shadow: 0 2px 18px rgba(10, 18, 50, 0.8); opacity: 0; transition: opacity 0.3s, transform 0.5s cubic-bezier(.2,1.5,.4,1); white-space: nowrap; text-align: center;
  background: linear-gradient(90deg, transparent, rgba(18, 27, 58, 0.72) 22%, rgba(18, 27, 58, 0.72) 78%, transparent); }
.ui .toast small { display: block; font-size: 13px; font-weight: 400; color: var(--dim); letter-spacing: 0.1em; margin-top: 3px; }
.ui .toast.show { opacity: 1; transform: translate(-50%, -50%) skewX(-6deg); }
body.shot .ui { display: none; }
@media (max-width: 640px) {
  .ui .title { left: 10px; top: 10px; padding: 8px 12px 10px; min-width: 0; }
  .ui .title b { font-size: 17px; }
  .ui .title small { display: none; }
  .ui .meter { font-size: 12px; margin-top: 2px; }
  .ui .buttons { right: 10px; top: 10px; flex-direction: column; gap: 6px; }
  .ui .buttons button { padding: 8px 12px; font-size: 12px; }
  .ui .hint { left: 12px; bottom: calc(48px + env(safe-area-inset-bottom)); transform: none; max-width: calc(100vw - 148px); white-space: normal; font-size: 13px; line-height: 1.5; padding: 9px 16px; }
  .ui .hint.pulse { animation: none; }
  .ui .toast { top: 18%; font-size: 19px; padding: 10px 26px; }
}
@media (max-height: 480px) and (min-width: 641px) {
  .ui .title { padding: 7px 12px 9px; }
  .ui .title b { font-size: 17px; }
  .ui .hint { left: 16px; bottom: 14px; transform: none; font-size: 12px; padding: 7px 16px; }
  .ui .hint.pulse { animation: none; }
}
`;

export class UI {
  constructor({ touch, onOverview, onSound, onReset, onHold }) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    const root = document.createElement('div');
    root.className = `ui${touch ? ' touch' : ''}`;
    root.innerHTML = `
      <div class="title"><a href="../../">← 游戏玩法</a><br><b>铲雪车</b><small>雪夜山路</small><span class="meter"></span></div>
      <div class="buttons"><button data-k="over">俯瞰</button><button data-k="sound" class="on">声音</button><button data-k="reset">重来</button></div>
      <div class="hint"></div><div class="toast"></div>
      <button class="hold">按住<br>开车</button>`;
    document.body.appendChild(root);
    this.root = root;
    const q = (s) => root.querySelector(s);
    this.hintEl = q('.hint'); this.meterEl = q('.meter'); this.toastEl = q('.toast'); this.holdEl = q('.hold');
    this.over = q('[data-k=over]');
    this.over.addEventListener('click', () => { onOverview(); this.over.blur(); });
    const snd = q('[data-k=sound]');
    snd.addEventListener('click', () => { onSound(snd.classList.toggle('on')); snd.blur(); });
    const rst = q('[data-k=reset]');
    rst.addEventListener('click', () => { onReset(); rst.blur(); });
    const hold = this.holdEl;
    const set = (v) => (e) => { e.preventDefault(); hold.classList.toggle('held', v); onHold(v); };
    hold.addEventListener('pointerdown', (e) => { try { hold.setPointerCapture(e.pointerId); } catch { /* synthetic */ } set(true)(e); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) hold.addEventListener(ev, set(false));
    hold.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('touchstart', () => root.classList.add('touch'), { once: true, passive: true });
    this.toastT = 0;
  }
  get touch() { return this.root.classList.contains('touch'); }
  hint(text) {
    if (this.hintEl.textContent === text) return;
    this.hintEl.textContent = text;
    this.hintEl.classList.remove('pulse');
    void this.hintEl.offsetWidth;
    this.hintEl.classList.add('pulse');
  }
  meter(text) { if (this.meterEl.textContent !== text) this.meterEl.textContent = text; }
  setOverview(on) { this.over.classList.toggle('on', on); this.over.textContent = on ? '回到车旁' : '俯瞰'; }
  toast(text, sub) {
    this.toastEl.textContent = text;
    if (sub) { const s = document.createElement('small'); s.textContent = sub; this.toastEl.appendChild(s); }
    this.toastEl.classList.add('show');
    this.toastT = 2.6;
  }
  /** Runs on game time. */
  update(dt) { if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) this.toastEl.classList.remove('show'); } }
  reset() { this.toastT = 0; this.toastEl.classList.remove('show'); this.setOverview(false); this.holdEl.classList.remove('held'); }
}
