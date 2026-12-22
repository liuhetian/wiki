---
description: "视线跟随网页的维护记录：取自本机 glare 工程里的自有 skill，没进 git，按 2026-12-12 的文件收齐；dev/ 开发记录不收，出图换成 agent-io，视频仍默认 maji，prompt 里的占位留给 AI 填、不改填空"
---

# 视线跟随网页（video-gaze-follow）

[视线跟随网页](../../skills/video-gaze-follow/index.md)的维护记录。

- **上游**：本机 glare 工程里的自有 skill，目录 `26.12/glare/video-gaze-follow`。同一工程的 `gaze-web` 是它的浏览器版：脚本和工作台模板从这个 skill 复制过去，用 Pyodide 在浏览器里跑，之后两边各自维护，不收
- **版本**：工程没进 git，没有 commit；取 2026-12-12 的文件，`SKILL.md` 最后改于 2026-12-11
- **跳过**：
    - `README.md` 和它配的路线图 `gaze-routing.png`：README 的要点写进了入口的领域建模
    - `dev/` 五篇开发记录：首尾帧为什么都用平视图、外圈连续可停时光流合成和叠化的对比（平均 PSNR 约 31 dB 对 27 dB）、被舍弃的四种方案（拖原 MP4、仅头部图集、生图双九宫格插帧、生图补回正中间帧）、待机为什么从环转视频尾段取材、背景花纹与抠图实测、视频黑边。都是讲原因的，原件留在 glare；入口原来末尾那节「开发」随之删掉
    - `assets/bust-framing-4x3.svg`：构图参考 PNG 的底稿，没有文件引用它，`make_framing.py` 自己画图，不读它
    - `.DS_Store`、`scripts/__pycache__/`
- **翻译之外的改动**：上游本来是中文、对 AI 讲述，没翻译
    - **出图换成 agent-io**：原文「需要代为生成时，使用用户选定的渠道」拆成两句：代为出图走[生成、编辑图片](../../skills/agent-io/reference/image.md)的 gpt-image-2.5，它加 `background: transparent` 就出 RGBA，正好走第一步的做法一；`compose_bust.py` 把 alpha 高于 32 的算人物，接口给人物部分的 alpha 250–254 不影响。参考图制作里重绘的「例如 nano banana」改成同一个编辑接口。没实跑
    - **视频仍默认 maji**：本站只接了 MiniMax H3 首尾帧，没有 4:3，也没拿这套时间轴 prompt 试过；环转、回正两段的时间轴是在 maji 成片上调出来的，用户定了保留，代为生成视频走用户选定的渠道
    - **`{{所选宽高比}}` 这类占位没改成填空**：四处都是 AI 按前面步骤的结果填的，不是读者开始前就知道的值，做成输入框读者答不上来
    - **路径与锚点**：`references/` 改名 `reference/`；中文标题自动生成的锚点改成显式 id（`#step1`–`#step5`、`#idle`、`#matting`，参考图制作页的 `#compose`、`#framing`、`#redraw`），链接文字从文件路径改成页名
    - **入口**：`name` 改成「视线跟随网页」，`description` 改写成什么时候用、用了做什么；开头补领域建模，构图参考图放进 `<figure>` 居中
    - 8 个脚本和工作台模板一字没改；整个目录打成 `video-gaze-follow.tar.gz` 放在目录里，frontmatter 的 `bundle` 标出
