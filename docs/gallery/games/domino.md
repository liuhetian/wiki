---
description: "沿着地板摆一串骨牌，点倒第一块，让最后一块撞响机关，叫醒木偶。"
---

# 多米诺 · 积木长龙

<iframe src="/gallery/games/assets/domino/index.html"
        style="width:100%;height:640px;border:1px solid #8884;border-radius:10px"
        loading="lazy" title="多米诺 · 积木长龙"></iframe>

[单独打开](assets/domino/index.html){ target="_blank" rel="noopener" } · [预览图](assets/domino/thumb.png){ target="_blank" rel="noopener" }

按住地板拖到机关前，骨牌会沿着手势排开。想先看连锁效果就选「帮我摆」，等提示变成「摆好了」，点第一块。

中途断了，在缺口补几块，再点晃动的那块继续。机关响过，醒来的木偶把新一盒骨牌送去下一段。

## 制作提示词 { #prompt }

> 按住在地板上拖，骨牌沿着手指走过的线一块块落下来，自动等距、自动朝向。

[查看完整提示词](assets/domino/source/prompt.txt){ target="_blank" rel="noopener" }。按原工程的公共约定和这款游戏的交接文档整理，保留操作、画风、声音和验收要求。

??? abstract "展开提示词"

    ```text
    --8<-- "gallery/games/assets/domino/source/prompt.txt"
    ```

## 骨牌怎么知道能不能撞到下一块？ { #source }

每块骨牌都有一个跟着它转动的长方体。程序算出它倾到多大角度会碰到下一块，再检查途中有没有更早撞上的障碍。只有撞得到，倾倒的动作才会传下去。

要在本地运行或修改，直接将[整个工程](assets/domino/source/source.tar.gz)下载到本地。解压后进入 `source/`，运行 `npm ci` 和 `npx vite`，打开 `http://localhost:5223`。改完用 `npx vite build` 生成静态网页。

游戏入口是 [`src/main.js`](assets/domino/source/src/main.js)。[`mechs/index.js`](assets/domino/source/src/mechs/index.js) 列出了铃铛、风车、木琴等六种机关。顺着对应的导入就能找到每一种的实现。

??? abstract "`dominoes.js` —— 骨牌倾倒和接触判定"

    ```js
    --8<-- "gallery/games/assets/domino/source/src/dominoes.js"
    ```
