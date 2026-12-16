---
description: "同一角色用 Three.js 和 Blender 各建一次。对照正侧脸、半身和全身，看单个角度的相似度和转到背面后的整体协调性。"
---

# 同一角色建两次 · Three.js 与 Blender 对照

**单看斜侧脸，Three.js 版已经很接近参考图。把镜头从正面转到背面，Blender 版的头发、肩袖和裙摆更协调。** 两版都还差一点神态，尤其是眼神。

<div class="grid" markdown>

<figure markdown>
![簪花向右的斜侧脸，花簪、鬓发与下颌](assets/character-modeling/three-portrait.webp)
<figcaption>Three.js ·《簪花》V4</figcaption>
</figure>

<figure markdown>
![桃夭向右的斜侧脸，花簪、鬓发与下颌](assets/character-modeling/portrait.webp)
<figcaption>Blender ·《桃夭》终稿</figcaption>
</figure>

</div>

| 方案 | 这次做得好的地方 | 还差在哪里 |
| --- | --- | --- |
| Three.js | 个别角度的五官和妆色贴近原图。网页里可以自由转动、放大、切换版本 | 转到侧面，脸颊到下颌的过渡偏平。拉远看，浅色水袖和长裙容易连成一片 |
| Blender | 侧脸起伏更清楚。转到背面，长发、水袖和内外裙仍分得开 | 正脸上眼线偏重，眼神比原图锐利。这次网页交付用的是预渲染镜头，只能沿既定路径看 |

两次都由 Codex 写代码独立建模。Three.js 用 JavaScript 在浏览器中实时绘制，Blender 用 Python 建模、Cycles 离线渲染。以下图片按相近角度排列，灯光和取景有差异。两套角色都保持固定站姿，未做骨骼和表情绑定。

## 脸像不像，正面和侧面要分开看 { #face }

从上到下依次是参考图、《簪花》和《桃夭》。正面看上眼睑遮住多少虹膜，侧面沿着鼻尖、唇峰一直看到下巴。点开图片可以放大。

<figure markdown>
![面部参考图，朝左、正脸、朝右](assets/character-modeling/reference-faces.webp){ loading=lazy }
<figcaption>参考图 · 正脸和左右侧脸</figcaption>
</figure>

<figure markdown>
![Three.js 簪花第四版的左右侧脸与正脸](assets/character-modeling/three-faces.webp){ loading=lazy }
<figcaption>Three.js · 脸颊的明暗变化较轻，下巴收得更尖</figcaption>
</figure>

<figure markdown>
![Blender 桃夭的左右侧脸与正脸](assets/character-modeling/faces.webp){ loading=lazy }
<figcaption>Blender · 鼻唇起伏更明显，鬓发也更厚</figcaption>
</figure>

<details markdown="1">
<summary>Three.js 四版对照 · 从正面五官改到侧脸</summary>

V1 定全身造型，V2 重做眼睑、虹膜和鼻唇，V3 调整眼神、肤质和下颌。补入左右侧脸参考后，V4 又改了鼻梁、下巴、耳廓和鬓发，保留了停止迭代时的预览光照。

<figure markdown>
![簪花 V1 至 V4 的同机位正脸与左侧脸](assets/character-modeling/three-versions.jpg){ loading=lazy }
<figcaption>从左到右为 V1 至 V4，先看眼角，再看下颌与颈部的交界</figcaption>
</figure>

</details>

<details markdown="1">
<summary>Blender 同机位素模与成片 · 看清妆色下面的形状</summary>

《桃夭》初模完成后，先用约 63 分钟调整全身，再用 71 分钟精修面部。两套模型都借用了参考图的局部妆色。下面把《桃夭》换成灰白材质，单独看眼睑、唇部和花簪的立体结构。

<div class="grid" markdown>

<figure markdown>
![桃夭斜侧面素模，眼睑、嘴唇和花簪的轮廓](assets/character-modeling/clay.webp){ loading=lazy }
<figcaption>Blender · 素模</figcaption>
</figure>

<figure markdown>
![桃夭同机位的彩色成片](assets/character-modeling/portrait.webp){ loading=lazy }
<figcaption>Blender · 成片</figcaption>
</figure>

</div>

</details>

## 从半身参考补到全身 { #figure }

<figure markdown>
![原始半身参考，花簪、颈饰与肩部羽饰](assets/character-modeling/reference-bust.webp){ width="460" loading=lazy }
<figcaption>半身参考图 · 原图到胸下为止</figcaption>
</figure>

<div class="grid" markdown>

<figure markdown>
![簪花正面半身，花簪、颈饰和肩头羽片](assets/character-modeling/three-bust.webp){ loading=lazy }
<figcaption>Three.js · 粉白花簪和金色肩饰</figcaption>
</figure>

<figure markdown>
![桃夭正面半身，发簪、颈饰和肩部羽饰](assets/character-modeling/bust.webp){ loading=lazy }
<figcaption>Blender · 红色羽片和蓝宝石颈饰</figcaption>
</figure>

</div>

**参考图没有画出手势、后发和下装，这三处最能看出两版的设计差异。** 《簪花》把右手放到腰前，侧面看粉白长裙向后铺开。《桃夭》让双手落在裙侧，用深红内裙衬出前襟，背面留出一整片白裙来放金色凤纹。

<figure markdown>
![簪花全身正面、侧面和背面，右手搭在腰前，粉色裙摆拖地](assets/character-modeling/three-full.webp){ loading=lazy }
<figcaption>Three.js · 正面、侧面、背面</figcaption>
</figure>

<figure markdown>
![桃夭全身正面、侧面和背面，红色内裙与白色外裙分层](assets/character-modeling/full.webp){ loading=lazy }
<figcaption>Blender · 正面、侧面、背面</figcaption>
</figure>

<details markdown="1">
<summary>服饰近看 · 花饰、手势、背饰与鞋履</summary>

<div class="grid" markdown>

<figure markdown>
![簪花的粉色花簪与红绳](assets/character-modeling/three-pin.webp){ loading=lazy }
<figcaption>Three.js · 花簪</figcaption>
</figure>

<figure markdown>
![桃夭肩头的金边羽片和花朵](assets/character-modeling/shoulder.webp){ loading=lazy }
<figcaption>Blender · 肩饰</figcaption>
</figure>

</div>

<div class="grid" markdown>

<figure markdown>
![簪花腰前的手指、戒指和手镯](assets/character-modeling/three-hand.webp){ loading=lazy }
<figcaption>Three.js · 手势与配饰</figcaption>
</figure>

<figure markdown>
![桃夭手边的金线和花枝刺绣](assets/character-modeling/embroidery.webp){ loading=lazy }
<figcaption>Blender · 手势与前襟</figcaption>
</figure>

</div>

<div class="grid" markdown>

<figure markdown>
![簪花的背梳与垂在长发上的花链](assets/character-modeling/three-back.webp){ loading=lazy }
<figcaption>Three.js · 发梳和背链</figcaption>
</figure>

<figure markdown>
![桃夭白裙下摆的金色凤纹](assets/character-modeling/train.webp){ loading=lazy }
<figcaption>Blender · 凤纹拖尾</figcaption>
</figure>

</div>

<div class="grid" markdown>

<figure markdown>
![簪花裙摆下的绣鞋](assets/character-modeling/three-shoes.webp){ loading=lazy }
<figcaption>Three.js · 及地长裙和鞋尖</figcaption>
</figure>

<figure markdown>
![桃夭绣鞋上的花朵和蓝色坠饰](assets/character-modeling/shoes.webp){ loading=lazy }
<figcaption>Blender · 鞋花与系带</figcaption>
</figure>

</div>

</details>

这次如果要在网页里随手转动、比较几版五官，我会选 **Three.js**。如果要交一套正面、侧面、背面都协调的角色设定图，我会选 **Blender**。
