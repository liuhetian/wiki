---
description: "拖着熨斗压平亚麻布，十字绣一针针上色。烫完十格，跟着小狐狸走完一趟旅行。"
---

# 熨斗 · 刺绣长卷

<iframe src="/gallery/games/assets/iron/index.html"
        style="width:100%;height:640px;border:1px solid #8884;border-radius:10px"
        loading="lazy" title="熨斗 · 刺绣长卷"></iframe>

[单独打开](assets/iron/index.html){ target="_blank" rel="noopener" } · [预览图](assets/iron/thumb.png){ target="_blank" rel="noopener" }

按住熨斗来回拖。先横着扫过布面，再回头找最深的褶子。来回多烫一遍，或停在上面让蒸汽慢慢熨开。

一格的烫平进度达到 95%，剩下的褶皱会自己舒展开。等针脚绣完，布卷就送来下一格。第十格小狐狸回到家，下一卷换块布再出发。

## 制作提示词 { #prompt }

> 桌上横着一条布带，眼前这一段皱得厉害，上面隐约有一幅没上色的绣样。按住拖动，熨斗跟着指针在布上滑，滑过的地方褶皱被压平。

[查看完整提示词](assets/iron/source/prompt.txt){ target="_blank" rel="noopener" }。按原工程的公共约定和这款游戏的交接文档整理，保留操作、画风、声音和验收要求。

??? abstract "展开提示词"

    ```text
    --8<-- "gallery/games/assets/iron/source/prompt.txt"
    ```

## 为什么深褶要多烫一遍？ { #source }

布面分成小格，每格记着还剩多少褶皱。底板中央压力大，边沿轻。每次滑过，浅褶能压掉大半，深褶还会留下一截。熨斗离开再回来，程序才按剩下的高度重新算一遍。

要在本地运行或修改，直接将[整个工程](assets/iron/source/source.tar.gz)下载到本地。解压后进入 `source/`，运行 `npm ci` 和 `npx vite`，打开 `http://localhost:5222`。改完用 `npx vite build` 生成静态网页。

游戏入口是 [`src/main.js`](assets/iron/source/src/main.js)。要换小狐狸的旅程，改 [`art/scenes.js`](assets/iron/source/src/art/scenes.js) 里的十幅绣样和 `SCENES` 排列顺序。

??? abstract "`world/cell.js` —— 熨斗底板和布面接触的地方"

    ```js
    --8<-- "gallery/games/assets/iron/source/src/world/cell.js"
    ```
