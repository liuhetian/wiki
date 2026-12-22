---
description: "点破一颗，或按住划破一串。鼓起的塑料膜慢慢贴平，露出三个包裹里藏的东西。"
---

# 泡泡纸 · 拆快递

<iframe src="/gallery/games/assets/bubble/index.html"
        style="width:100%;height:640px;border:1px solid #8884;border-radius:10px"
        loading="lazy" title="泡泡纸 · 拆快递"></iframe>

[单独打开](assets/bubble/index.html){ target="_blank" rel="noopener" } · [预览图](assets/bubble/thumb.png){ target="_blank" rel="noopener" }

点一下捏破一个泡，按住沿一排划过去就能连着捏。碰到瘪下去又弹回来的，等它鼓起来再按一次。

左上角显示还剩几个泡。清完一张，包装膜会被揭走。三件东西都摆在桌上后，还可以逐件点一点。

## 制作提示词 { #prompt }

> 点一下，破一个泡。按住划过去，一路破一串。

[查看完整提示词](assets/bubble/source/prompt.txt){ target="_blank" rel="noopener" }。按原工程的公共约定和这款游戏的交接文档整理，保留操作、画风、声音和验收要求。

??? abstract "展开提示词"

    ```text
    --8<-- "gallery/games/assets/bubble/source/prompt.txt"
    ```

## 为什么有些泡要按两次？ { #source }

每张膜铺好时，程序随机挑出约一成的泡。第一次按到它们，只压瘪再回弹。回弹头 0.16 秒内的触碰不算第二次，手指划过时就不会顺便把它们也捏破。

要在本地运行或修改，直接将[整个工程](assets/bubble/source/source.tar.gz)下载到本地。解压后进入 `source/`，运行 `npm ci` 和 `npx vite`，打开 `http://localhost:5227`。改完用 `npx vite build` 生成静态网页。

游戏入口是 [`src/main.js`](assets/bubble/source/src/main.js)。[`game.js`](assets/bubble/source/src/game.js) 里的 `PARCELS` 定义包裹的顺序、泡的大小和目标数量。每件物品的模型在 `items/` 目录里。

??? abstract "`popper.js` —— 按压、破裂和回弹"

    ```js
    --8<-- "gallery/games/assets/bubble/source/src/popper.js"
    ```
