---
description: "沿山路推开积雪，点亮沿途的窗灯。顶开大雪堆，救出来的伙伴会跟在车后。"
---

# 铲雪车 · 雪夜山路

<iframe src="/gallery/games/assets/snow/index.html"
        style="width:100%;height:640px;border:1px solid #8884;border-radius:10px"
        loading="lazy" title="铲雪车 · 雪夜山路"></iframe>

[单独打开](assets/snow/index.html){ target="_blank" rel="noopener" } · [预览图](assets/snow/thumb.png){ target="_blank" rel="noopener" }

按住空格、↑ 或 W 开车，松手就停。也可以在画面上按住，往路的前方拖得越远，车就开得越快。手机上按住右下角的「开车」即可。

碰到拦路的雪堆时继续按住。救出第六位伙伴后，切到「俯瞰」看队伍最前面那一位挥手回家。

## 制作提示词 { #prompt }

> 按住往前开。铲刀前面的雪越积越高，积满了向两侧甩出去，落成路边的雪墙。身后留下一条干净的深色路面。

[查看完整提示词](assets/snow/source/prompt.txt){ target="_blank" rel="noopener" }。按原工程的公共约定和这款游戏的交接文档整理，保留操作、画风、声音和验收要求。

??? abstract "展开提示词"

    ```text
    --8<-- "gallery/games/assets/snow/source/prompt.txt"
    ```

## 铲刀前的雪为什么像在翻滚？ { #source }

铲刀前有一整张会变形的网格。积雪量决定它鼓多高，停车时雪堆会塌下去，甩雪时两端先翻出铲刀。网格上的褶皱不断往前走，看起来就像新雪不断卷上来。

要在本地运行或修改，直接将[整个工程](assets/snow/source/source.tar.gz)下载到本地。解压后进入 `source/`，运行 `npm ci` 和 `npx vite`，打开 `http://localhost:5221`。改完用 `npx vite build` 生成静态网页。

游戏入口是 [`src/main.js`](assets/snow/source/src/main.js)。在 [`game.js`](assets/snow/source/src/game.js) 里调 `FILL_DIST`，改变每次甩雪前要开的距离。调 `DIG_TIME`，改变救出伙伴要顶住多久。

??? abstract "`actors/pile.js` —— 铲刀前的雪堆"

    ```js
    --8<-- "gallery/games/assets/snow/source/src/actors/pile.js"
    ```
