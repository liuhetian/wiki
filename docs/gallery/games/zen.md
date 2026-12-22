---
description: "用木耙绕石头拖出一圈圈沙纹。耙满一庭，镜头升到正上方，画上落一枚红印。"
---

# 枯山水 · 耙沙

<iframe src="/gallery/games/assets/zen/index.html"
        style="width:100%;height:640px;border:1px solid #8884;border-radius:10px"
        loading="lazy" title="枯山水 · 耙沙"></iframe>

[单独打开](assets/zen/index.html){ target="_blank" rel="noopener" } · [预览图](assets/zen/thumb.png){ target="_blank" rel="noopener" }

按住沙面慢慢画一条弧线，再横穿过去，新纹路会盖住旧纹路。默认七齿，选「细耙」换五齿，「宽耙」换九齿，再点一次回到七齿。

「石纹」会绕着石头画出成圈的纹路。「抹平」让木板推平整片沙面。「重来」会换一个庭院布局。

## 制作提示词 { #prompt }

> 按住拖动，木耙跟着指针走，耙过的沙面留下 7 道平行的沟。笔画怎么弯，沟纹就怎么弯。新的一笔盖掉旧的。

[查看完整提示词](assets/zen/source/prompt.txt){ target="_blank" rel="noopener" }。按原工程的公共约定和这款游戏的交接文档整理，保留操作、画风、声音和验收要求。

??? abstract "展开提示词"

    ```text
    --8<-- "gallery/games/assets/zen/source/prompt.txt"
    ```

## 转弯时，沟和沙脊怎么一起留下来？ { #source }

程序先把一个耙齿压出的沟底和两边隆起的沙脊存成一条曲线。木耙移动时，沿每一齿的轨迹把这条曲线写进高度图。另一项数值记这里有没有耙过，反复经过同一处也只算一处。

要在本地运行或修改，直接将[整个工程](assets/zen/source/source.tar.gz)下载到本地。解压后进入 `source/`，运行 `npm ci` 和 `npx vite`，打开 `http://localhost:5226`。改完用 `npx vite build` 生成静态网页。

游戏入口是 [`src/main.js`](assets/zen/source/src/main.js)。在 [`config.js`](assets/zen/source/src/config.js) 里，`HEADS` 控制耙齿数量和间距，`DEPTH` 控制沟深，`GOAL` 决定耙到多少落印。

??? abstract "`sand/field.js` —— 沙面的高度与覆盖记录"

    ```js
    --8<-- "gallery/games/assets/zen/source/src/sand/field.js"
    ```
