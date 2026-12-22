import { clamp } from './hand.js';
import { BREAK } from './chunks.js';
import { PRESS_MIN } from './pressing.js';

/** Game, part 5: counter, hint line and buttons, refreshed every drawn frame. */
export const wording = {
  words() {
    const { ui } = this, i = this.index, b = this.body;
    const phone = this.coarse || innerWidth < 640;
    if (i < 8) {
      const broke = this.def.tool === 'press' && this.tool === 'press' && this.cuts === 0;
      const pct = this.breaking ? 100 : clamp(Math.round((1 - b.squash) / (1 - BREAK) * 60), 0, 60);
      ui.meter(`第 ${i + 1} 块 / 8 · ${broke ? `压了 ${!this.breaking ? pct : this.chunks.active ? Math.round(60 + 39 * (1 - clamp((this.sinkY - PRESS_MIN) / 2, 0, 1))) : 100}%` : `已切 ${this.cuts} 片`}`);
    } else ui.meter(this.phase === 'finale' ? '8 块都切完了' : `八色砖 · 已切 ${this.cuts} 片`);
    const done = i + (['sweep', 'leave', 'rest'].includes(this.phase) ? 1 : 0);
    ui.dots(this.dotColors ??= [], Math.min(8, done), i < 8 && done === i ? i : -1);
    ui.tool(this.tool, this.def.any ? null : this.def.tool);
    let h = '';
    if (this.phase === 'play' || this.phase === 'enter') {
      const known = this.total > 2 && (this.idle ?? 0) < 4 && !(this.index === 7 && this.cuts === 0);
      if (this.tool === 'press') h = this.breaking || this.held ? '' : '压板：按住不动';
      else if (this.index === 8 && this.cuts === 0 && !this.slit) h = '这一块也能切 · 按「重来」换一盘配色';
      else if (this.tool === 'wave' && this.cuts === 0 && !this.slit) h = '波浪刀：按住往下拖，切面是一道道波浪';
      else if (known) h = '';
      else if (this.slit && this.ky > 0.02) h = this.held ? '压到底，这一片就下来了' : '';
      else h = phone ? (this.cuts > 2 ? '按住往下拖 · 左右拖改厚薄' : '按住往下拖') : '按住往下拖，把刀压到底 · 左右拖换位置';
      if (this.index === 7 && this.cuts === 0 && this.phase === 'play' && this.tool !== 'press' && !this.slit) h = phone ? '按住往下拖 · 三样工具随便换' : '按住往下拖，把刀压到底 · 三样工具随便换';
    }
    // tell about hurrying until it has been used once
    const skip = this.rush.used ? '' : phone ? '点一下，快进' : '点一下或按住，快进';
    if (this.phase === 'finale') h = skip ? `八种颜色，压成一块 · ${skip}` : '八种颜色，压成一块';
    else if (skip && (i < 3 || i === 8) && (this.phase === 'sweep' || this.phase === 'leave' || this.phase === 'rest' || (this.phase === 'stub' && this.pt > 1))) h = skip;
    ui.hint(h);
  },
};
