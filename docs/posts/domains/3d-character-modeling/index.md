---
description: "从一张半身图和一张面部三视图出发，用 Blender 建出静态全身角色。对照原图、素模和成片，看五官、发饰与衣裙在不同角度下的效果"
---

# 3D 角色建模实测 · Blender 里的桃夭

**这次最满意的是全身造型，最难还原的是眼神。** 两张参考图只画到胸下。把镜头转到侧面和背面，长发、水袖和拖尾各自怎么垂落，都要在建模时补全。

<figure markdown>
![桃夭全身终稿，正面、侧面、背面并排](assets/full.webp)
<figcaption>同一个 Blender 模型，三个机位。侧面能看到裙摆前短后长，背面能看到长发与凤纹之间的留白。</figcaption>
</figure>

## 从半身图到全身 { #bust }

原图把粉色花瓣、金线和蓝宝石集中在脸和肩膀周围。补下半身时，腰封接着用蓝宝石，裙摆用大块红色内衬呼应发间的红绳，鞋面再带一朵小花。

<div class="grid" markdown>

<figure markdown>
![半身参考图，花簪、颈饰和双肩羽饰](assets/reference-bust.webp){ loading=lazy }
<figcaption>半身参考图</figcaption>
</figure>

<figure markdown>
![Blender 半身正面，花簪、颈饰与肩饰的相对位置](assets/bust.webp){ loading=lazy }
<figcaption>Blender 终稿 · 相近取景</figcaption>
</figure>

</div>

## 正脸看眼神，侧脸看鼻唇和下颌 { #face }

对照上下两组三视图，先看侧脸。从鼻尖到下巴的起伏已经比较接近。回到正面，模型的上眼线更重，目光更锐利。两侧的鬓发也更厚，遮住了一部分脸颊。

<figure markdown>
![面部参考图，朝左、正脸、朝右](assets/reference-faces.webp){ loading=lazy }
<figcaption>面部参考图</figcaption>
</figure>

<figure markdown>
![Blender 面部终稿，朝左、正脸、朝右](assets/faces.webp){ loading=lazy }
<figcaption>Blender 终稿 · 点开大图可对照眼睑、唇线和下巴</figcaption>
</figure>

### 去掉妆色，还能看到哪些细节 { #clay }

脸部和嘴唇用到了参考图里的妆色。换成统一的灰白材质，能单独看清眼睑包住眼球的弧度、上下唇的厚度，以及花瓣和发丝的层次。

<div class="grid" markdown>

<figure markdown>
![斜侧面素模，显示眼眶、鼻翼、唇部与花簪的立体形状](assets/clay.webp){ loading=lazy }
<figcaption>素模 · 保留网格和发丝</figcaption>
</figure>

<figure markdown>
![同机位彩色渲染，显示灰蓝虹膜、妆色与花簪的珠光](assets/portrait.webp){ loading=lazy }
<figcaption>同机位成片 · 看妆色、珠光和发丝反光</figcaption>
</figure>

</div>

## 从肩饰到鞋面 { #costume }

<div class="grid" markdown>

<figure markdown>
![金边羽片和粉色花朵叠在肩头](assets/shoulder.webp){ loading=lazy }
<figcaption>肩饰 · 花朵压住羽片和水袖的接缝</figcaption>
</figure>

<figure markdown>
![手指垂在红色裙片旁，前襟有沿金线分布的花朵](assets/embroidery.webp){ loading=lazy }
<figcaption>前襟 · 花枝沿裙片向下延伸</figcaption>
</figure>

</div>

<div class="grid" markdown>

<figure markdown>
![白色后裙的金色凤纹与下层红色裙边](assets/train.webp){ loading=lazy }
<figcaption>后裙 · 金线勾出凤纹，红色内裙从下摆露出</figcaption>
</figure>

<figure markdown>
![鞋面花饰、红色系带与蓝色坠饰](assets/shoes.webp){ loading=lazy }
<figcaption>鞋履 · 花瓣和蓝色坠饰呼应头饰与颈饰</figcaption>
</figure>

</div>

## 这次两条路线各做到了哪一步 { #result }

同一角色也用 Three.js 做了四版，从正面五官一路改到侧脸。**Three.js 版在个别角度已经很接近参考图。连着看正面、侧面和背面，这次 Blender 版的头身比例、发量和衣裙轮廓更协调。** 两版都还没完全还原参考图的神态。

这组图来自 Blender 5.3 的 Cycles 渲染。Codex 用 Python 生成网格和曲线，初模后先用约 63 分钟调整全身，再用 71 分钟精修面部。终稿有约 347 万个原始网格面、32,452 条发丝。角色保持固定站姿，尚未做骨骼蒙皮和表情绑定。
