---
description: "往下拖刀切开彩沙，看薄片倒下、崩散，切面露出彩虹和螺旋。八块沙切完还能再切一块八色砖。"
---

# 切沙 · 摄影棚

<iframe src="/gallery/games/assets/sand/index.html"
        style="width:100%;height:640px;border:1px solid #8884;border-radius:10px"
        loading="lazy" title="切沙 · 摄影棚"></iframe>

[单独打开](assets/sand/index.html){ target="_blank" rel="noopener" } · [预览图](assets/sand/thumb.png){ target="_blank" rel="noopener" }

按住往下拖，把刀压到底才切下一片。左右拖能调厚薄。换到波浪刀时，留意切面上的起伏。用压板时，按住不动就会往下压。

第八块沙堡可以自由换三样工具。最后，八种颜色重新压成一块砖，依然能切。点「重来」会换一盘配色。

## 制作提示词 { #prompt }

> 沙块摆在台子中央。按住往下拖，刀压进沙块；拖到底，切下一片。片倒下去，散开。松手，刀抬起来，自动挪到下一刀的位置。

[查看完整提示词](assets/sand/source/prompt.txt){ target="_blank" rel="noopener" }。按原工程的公共约定和这款游戏的交接文档整理，保留操作、画风、声音和验收要求。

??? abstract "展开提示词"

    ```text
    --8<-- "gallery/games/assets/sand/source/prompt.txt"
    ```

## 沙片散开时，颗粒怎么正好从缺口掉出来？ { #source }

每颗沙粒在切片里都有一个起始位置。切片向前倒，碎裂从上缘向下推进。颗粒和切片表面用同一个随机函数判断哪里先碎，粒子飞出来的位置也就正好空出一块。

要在本地运行或修改，直接将[整个工程](assets/sand/source/source.tar.gz)下载到本地。解压后进入 `source/`，运行 `npm ci` 和 `npx vite`，打开 `http://localhost:5228`。改完用 `npx vite build` 生成静态网页。

游戏入口是 [`src/main.js`](assets/sand/source/src/main.js)。[`config.js`](assets/sand/source/src/config.js) 里的 `BASE` 排出八块沙的形状、夹心和工具。要换最后一块八色砖的配色，看 `makeFinal`。

??? abstract "`slab.js` —— 切片倾倒和崩碎"

    ```js
    --8<-- "gallery/games/assets/sand/source/src/slab.js"
    ```
