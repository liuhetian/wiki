---
description: "用扇形水柱扫掉青苔，换点射冲开泥层，洗出一院蓝白花砖。"
---

# 高压水枪 · 地中海院子

<iframe src="/gallery/games/assets/wash/index.html"
        style="width:100%;height:640px;border:1px solid #8884;border-radius:10px"
        loading="lazy" title="高压水枪 · 地中海院子"></iframe>

[单独打开](assets/wash/index.html){ target="_blank" rel="noopener" } · [预览图](assets/wash/thumb.png){ target="_blank" rel="noopener" }

按住画面喷水，拖动改变落点。先用「扇形」扫一大片，再用「点射」对准仍然发灰的砖缝，停一会儿再移开。

依次清洗地面、喷泉、台阶和矮墙。每区洗到 97% 就会自动收尾。洗完后点一下画面，可以转着看整个院子。

## 制作提示词 { #prompt }

> 按住，水枪朝指针落点喷水。水柱打到哪，哪里的脏东西被冲掉。扫一遍只掉一层，停着冲或来回扫才彻底干净。

[查看完整提示词](assets/wash/source/prompt.txt){ target="_blank" rel="noopener" }。按原工程的公共约定和这款游戏的交接文档整理，保留操作、画风、声音和验收要求。

??? abstract "展开提示词"

    ```text
    --8<-- "gallery/games/assets/wash/source/prompt.txt"
    ```

## 冲过一遍，花砖为什么还是灰的？ { #source }

同一张纹理的四个通道分别记青苔、泥、湿度和流下来的泥水。青苔掉了，底下还能留着泥。算干净程度时，青苔占三成，泥占七成，刚冲湿的地面也能算干净。

要在本地运行或修改，直接将[整个工程](assets/wash/source/source.tar.gz)下载到本地。解压后进入 `source/`，运行 `npm ci` 和 `npx vite`，打开 `http://localhost:5225`。改完用 `npx vite build` 生成静态网页。

游戏入口是 [`src/main.js`](assets/wash/source/src/main.js)。[`dirt/spray.js`](assets/wash/source/src/dirt/spray.js) 里的 `NOZZLES` 决定两种喷头的覆盖范围和冲掉污渍的速度。

??? abstract "`dirt/field.js` —— 每块表面上的青苔、泥和水"

    ```js
    --8<-- "gallery/games/assets/wash/source/src/dirt/field.js"
    ```
