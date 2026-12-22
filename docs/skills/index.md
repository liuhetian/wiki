---
description: "给 AI 挂载执行的成套资产，是板块那根从通用到具体的轴的背面：每一层都可以有一个影子，只留一种做法，写成守则加脚本，很少讲原因；按 Claude skill 的标准目录组织，整棵树可以直接当远程 skill 用"
copy_source: true
---

# Skills

给 AI 挂载执行的成套资产，是[板块那根轴](../projects/wiki/sections.md#skill)的背面：笔记、Gallery、文章、项目每一层都可以有一个影子，只留一种做法，写成 AI 照着做的守则加脚本，很少讲原因，原因留在正面。按 Claude skill 的标准目录组织、作为给 Claude Code 的 skill 维护，同时整理成人可读的页面发到这里；整棵树可以直接当远程 skill 用。

## 基础

- [本 wiki 写作规范](wiki-guide/index.md) —— 往这个 wiki 写东西前先读：写作流程、放哪个板块、硬规矩、什么场景用什么语法、文风；课程页怎么写、写 skill、精简检查是三个子 skill
- [Agent 基础能力](agent-io/index.md) —— 给新 Agent 装上读 PDF、音视频、生成媒体、网络搜索等能力：每个能力一篇接入说明，需要时配一个 `uv run` 脚本；已接入：阅读 PDF、转录音频、阅读视频、网络搜索、解析分享链接、读取邮箱、生成语音、生成音乐、生成编辑图片、生成视频、调用 DeepSeek、结构化判断（默认 Jev，另接三家）

## 调研与收集

- [收纳](collect/index.md) —— 把外面的仓库、网站、帖子、视频、图收进本 wiki 时用：正面（笔记、Gallery、文章、项目）和背面（skill）分开分诊，可以两面都收；有要我定的先问，问完才交出交接 prompt，指明每面照哪页收；另管外部材料和维护记录的共用规矩
- [调研项目](project-research/index.md) —— 要了解、拆解或复刻项目时用：概要几百字讲是什么，粗讲几千字按功能展示机制与实例，细讲沿问题和源码学设计，写书做复刻、领域对比或实验；四档可独立使用
- [整理视频为笔记](video-note/index.md) —— 要把视频或图文帖整理成学习笔记时用：分下载、分析、输出三段，前两段跑 agent-io 的平台下载脚本和 video_read，取下内容、出关键帧和转写；输出段出证据索引和篇幅预算，Agent 按预算写学习型笔记，写完打分验收（吸纳自 Rimagination/bili-note）
- [获取热点](hot-topics/index.md) —— 想知道 AI 圈此刻在热什么、最近发生了什么时用：当前热点榜和事件来龙去脉、过去 24 小时或一周的精选、按公司模型人物搜最近动态、日报周报月报；一个信息源一篇，现在接了 AIHOT 和 linux.do 日报（音频）

## 写作与协作 { #collab }

- [写作口味](writing/index.md) —— 报纸版 HTML、滚动 deck、去 AI 味、檄文，互相独立的写作 skill
- [盘问我（grilling）](grilling.md) —— 给方案、决定或想法做压力测试时用，说 grill（盘问）类触发词也算：AI 按设计树一轮一轮编号提问、每题附推荐答案，事实自己查、决策等用户答，达成一致前不动手（吸纳自 mattpocock/skills，中译；[维护记录](../maintenance/skills/grilling.md)）
- [带文档盘问（grill-with-docs）](grill-with-docs/index.md) —— 想把方案或设计盘问清楚、同时留下文档时用：按盘问我一轮轮拷问，边问边把术语写进 `GLOSSARY.md`、把难以回退的决策写成 ADR；依赖的[领域建模](grill-with-docs/domain-modeling/index.md)聊术语、写 ADR 时也能单独用（吸纳自 mattpocock/skills，中译；[维护记录](../maintenance/skills/grill-with-docs.md)）
- [对话提示词](chat-prompts/index.md) —— 按场景挑一段通用对话 prompt 照做：理清问题、查证研究、学概念、写作与提示词、职业与人生五类共 13 个，每个是独立的 skill，整页能直接粘进对话框（取自 prompt-cards.cyanfish.site，去掉卡牌包装重组；[维护记录](../maintenance/skills/chat-prompts.md)）

## 写代码

- [新建项目](new-project/index.md) —— 用户要新建一个项目、还没开始写代码时用：先让用户写好只有标题、背景、决策的 README（可选用范围铁闸、架构先知协助定边界与选型），再照 README 推荐常驻 prompt、harness 和 skill，用户定了才写进 `AGENTS.md`；做完之前不写代码；编码守则、范围铁闸、架构先知是它的子 skill（编码守则吸纳自 multica-ai/andrej-karpathy-skills，MIT，中译）
- [文档开发法](subwiki/index.md) —— 自己开发的项目要长期维护时用：文档写在项目的 `docs/` 里，六个固定板块讲背景与现状、需求、运维、开发、时间线和待办，由 AI 跟着代码维护；AI 也要来用这个项目时，再由项目的服务把它挂成站点，人读 HTML、AI 读 .md；要在文档里嵌接口的实时数据、要把它收进本 wiki 的项目板块，各有一页可选
- [骨架开发法](skeleton-dev.md) —— 后端结构复杂、怕 AI 一次生成一大堆代码读不过来时用：先出一份结构是真的、函数体留空的骨架给人读和批准，再复制成副本写实码；之后改设计都先改骨架，用对齐检查脚本防两边漂移
- [编程指令](coding-prompts/index.md) —— 开发、排障、维护和上线前直接用的 5 个独立 skill：防凭印象乱答的实事求是、读陌生代码的骨架阅读、定位 bug 的根因追踪、过程指挥的 14 句 Agent 短句，以及上线前的上线体检（来自 prompt-cards.cyanfish.site、公众号刘小排r、linux.do flamecode 与本站整理；[维护记录](../maintenance/skills/chat-prompts.md)）
- [FastAPI 后端](fastapi/index.md) —— 依赖注入、SQLModel 分层建模、按需参考的一整套后端约定
- [Dashboard 后台](dashboard/index.md) —— 形状目录 + 每形状一个可玩的活 demo
- [数据可视化](data-visualization/index.md) —— 可视化 skill 的大目录；每套方法独立维护规则、模板与可运行 demo
- [前端画布](canvas/index.md) —— 无限画布/白板/节点图的 L1–L4 四级选型，比较成本与实用性，每级一个可玩的活 demo
- [Hairline 等距线稿图](hairline/index.md) —— 要给网页画一张会回应指针的等距线稿插图时用（产品页主图、空状态、文档配图；给一个想法，或一个现成的 SVG 图标、标志）：在 @lucasmarkes/hairline 的固定引擎上只写一个图形文件，守十条规则，构建、校验、拍八张图看样直到合格，交一个零依赖、双击就能打开的单文件 HTML（吸纳自 lucasmarkes/hairline，MIT；[维护记录](../maintenance/skills/hairline.md)）

## 演示文稿

- [PPT Master](ppt-master/index.md) —— 做 PPT、幻灯片、课件时用：要生成可编辑的原生 PPTX，装上游 ppt-master 跑；先规划、定讲法、写配图 prompt，用规划 deck、沟通模式、生成配图三个子 skill，视觉风格、画风、版型在 Gallery 挑（吸纳自 hugohe3/ppt-master，MIT，中译；[维护记录](../maintenance/skills/ppt-master.md)）

## 出图与视频

- [手绘风格出图](handdraw/index.md) —— 从 365 种画风、167 种版式、36 种主题色里挑组合拼成生图 prompt：单张图、海报、文章或视频封面、长文配图、两种画风融合、IP 形象全套卡片；数据在 Gallery 的手绘风格库，吸纳自 yang0/handraw-style
- [写真拍摄企划](photo-shoot/index.md) —— 要策划人像拍摄、出写真样片时用：个人写真、情侣、婚纱、亲子、全家福、古风、Cosplay 等任意题材和人数；首轮出三张时空方向卡，选定后逐人定服装发型妆容、编 8 张 Shot，出一张 8 宫格预览和分享文案；出图走 agent-io，保存工程时带 9 个脚本（吸纳自 yang0/handraw-style 的 couple-photo-orchestrator，MIT）
- [旧刊物海报](pulp-poster.md) —— 要把一张照片做成九十年代旧刊物电影海报时用：读图填场景卡，按有没有要认出来的脸选主体档位，在变化引擎里配方，编四段 prompt 调 gpt-image-2.5 编辑接口改图，质检后最多定向修正一次；交成图加几句创作思路（吸纳自 Nealsun1993/neil-quentin，MIT，中译）
- [图片提示词反推](image-prompt-reverse/index.md) —— 从参考图反推生图 prompt：简化版[七维拆解](image-prompt-reverse/seven-dimensions/index.md)，人弄懂拆法、自己跟看图模型分两轮问（整理自 linux.do 帖子；[维护记录](../maintenance/skills/seven-dimensions.md)）；完整版[从图反推 prompt](image-prompt-reverse/get-prompt-from-image/index.md)，AI 直接产出中英正向 prompt 和负向词（吸纳自 wuyoscar/GPT-Image2-Skill，原作者 LunarXuan，MIT，中译；[维护记录](../maintenance/skills/get-prompt-from-image.md)）
- [anidoodle 代码手绘](anidoodle/index.md) —— 要用代码画画、做动画时用：32 种画风的静帧、自己画出来的延时、任意长度的影片、讲解片、发布片和响应页面操作的网页动画，配乐也用代码作曲；能仿用户给的图的画风、跨镜头保持角色一致、教人画画。同一份源码到哪都出同样的像素和声音，不用任何生成素材；带 Node 引擎和 30 篇画风配方（吸纳自 alexgreensh/anidoodle，Apache-2.0）
- [HyperFrames](hyperframes.md) —— 要用 HTML 写视频、渲染成 MP4，或让 agent 做发布片、讲解片、数据片时用：一页概要讲清 HyperFrames 的导演纪律 —— 三条故事线挑一条、SPEC 把形容词换成数字并禁掉默认样子、用陌生人的眼光复查 —— 和逐帧确定的渲染合同、各类片子读什么；CLI、素材、组件库和脚本在上游（吸纳自 heygen-com/hyperframes，Apache-2.0；[维护记录](../maintenance/skills/hyperframes.md)）
- [Vibe 知识短片](vibe-knowledge-film/index.md) —— 要做没有旁白、靠底部字幕讲的 16:9 知识短片时用（抖音「Vibe知识大赏」那类，给一个题目或一份文案）：先立事实表，给每个概念找外行认得的形象，文案和分镜表一起写，再用代码逐帧画出来、看着截图改，寓言、夜曲两套外观，配合成音效；交工程目录、成片和事实表。有人声口播的讲解片不用它（吸纳自 HeyChengC/vibe-knowledge-film，MIT；[维护记录](../maintenance/skills/vibe-knowledge-film.md)）
- [视频生成](video-gen/index.md) —— 用生图、生视频模型做 AI 视频时用：按题材和环节挑子 skill；已收东方仙侠视觉导演，给仙侠场景写生图提示词（吸纳自 liyue-aigc/xianxia-visual-director）；小说转漫剧，把网文小说一步步做成竖屏漫剧或推文视频（整理自 linux.do 鸭老师分享的提示词包）
- [视线跟随网页](video-gaze-follow/index.md) —— 要把一张角色图做成鼠标视线跟随网页时用（看板娘、头部跟随鼠标的角色页）：定纯色背景的平视图，生成环转、回正两段视频，用脚本抽帧打包成光流图集，指针指到哪角色就看向哪，正视时带呼吸和眨眼；五步各交一次工作台网页给用户确认（自有，取自 glare 工程；[维护记录](../maintenance/skills/video-gaze-follow.md)）

## 建站与部署

- [网站部署](site-deploy/index.md) —— 要把一个网站发到线上时用：按纯静态、口令站、有服务三种挑路线，带视频等大文件的公开站走私有 COS 桶加 CDN 加用量封顶，其余走 EdgeOne Makers；每条路线几页步骤，配脚本；另有子账号按前缀授权、限时分享地址两页

## 逆向与安全

- [Windows 软件逆向（exe-reverse）](exe-reverse.md) —— 逆向 Windows 本地软件（`.exe`/`.dll`/`.sys`/`.msi`）、定位授权校验、给二进制打补丁又不打坏、判断「只改客户端能不能成」时用：一页概要讲清这个 skill 把逆向分成哪些情况、靠什么纪律收口，逐层操作和脚本在上游；限用于自己的软件、授权样本和竞赛沙箱（吸纳自 reverse-skill-lab/exe-reverse，MIT；[维护记录](../maintenance/skills/exe-reverse.md)）
