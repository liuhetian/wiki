---
description: "拖着扫地机器人穿过暗房，发光的豆子打着旋钻进吸口。第二间屋里还有一只猫等着搭车。"
---

# 扫地机器人 · 夜游

<iframe src="/gallery/games/assets/vac/index.html"
        style="width:100%;height:640px;border:1px solid #8884;border-radius:10px"
        loading="lazy" title="扫地机器人 · 夜游"></iframe>

[单独打开](assets/vac/index.html){ target="_blank" rel="noopener" } · [预览图](assets/vac/thumb.png){ target="_blank" rel="noopener" }

按住地板拖动，机器人会朝指针滑过去。先从豆子堆边上擦过去，能看清最外圈的豆子被拉成光丝。

吸到九成，对面的门就开了。找不到剩下的豆子就切到「俯瞰」看角落。开进第二间屋时，留意沙发上的眼睛。

## 制作提示词 { #prompt }

> 按住拖动，机器人在地板上朝指针滑过去。靠近豆子时，豆子被吸着打旋飞进机器人。一间屋子吸到九成干净，对面的门打开，开进下一间。

[查看完整提示词](assets/vac/source/prompt.txt){ target="_blank" rel="noopener" }。按原工程的公共约定和这款游戏的交接文档整理，保留操作、画风、声音和验收要求。

??? abstract "展开提示词"

    ```text
    --8<-- "gallery/games/assets/vac/source/prompt.txt"
    ```

## 满地的豆子都要每帧更新吗？ { #source }

每颗豆子都有固定编号，绘制时的位置可以交换。被吸动的排在数组前面，静止的跟在后面，吸完的从末尾移走。每帧只算前面那一段的运动，再把速度用来拉长光丝。

要在本地运行或修改，直接将[整个工程](assets/vac/source/source.tar.gz)下载到本地。解压后进入 `source/`，运行 `npm ci` 和 `npx vite`，打开 `http://localhost:5224`。改完用 `npx vite build` 生成静态网页。

游戏入口是 [`src/main.js`](assets/vac/source/src/main.js)。想挪动家具、改变绕行路线，改 [`rooms/layouts.js`](assets/vac/source/src/rooms/layouts.js) 里的房间布局。

??? abstract "`world/beans.js` —— 光豆的吸入轨迹和绘制"

    ```js
    --8<-- "gallery/games/assets/vac/source/src/world/beans.js"
    ```
