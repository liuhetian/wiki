---
description: "项目是一个具体的东西：概要讲是什么，粗讲按功能展示机制与实例，细讲沿问题拆源码和验证，写书做复刻、对比或实验；按领域分组，升级沿用同一个入口"
copy_source: true
---

# 项目

项目是一个具体的东西 —— 自己做的软件、别人的仓库 —— 讲它解了哪些问题，每个问题只留它自己那一种方案；问题之间互相牵连，一个怎么解会牵制另一个，读者拿走的是整个东西怎么造。在[板块的那根轴](wiki/sections.md#axis)上它在最具体那头；一个通用问题讲几种方案的是[文章](../posts/index.md)。一个项目一个目录，按领域分组；只为这个项目写的操作手册、截图跟着项目放。

按[调研项目](../skills/project-research/index.md)选深度，项目索引用「概要：」「粗讲：」「细讲：」「自有：」标明对应页面：

- **概要**：三四段、400 字以内，知道是什么、主路径与分工；版本和出处放脚注，独立概要不建维护记录。追问按问答补在正文后，不受概要字数限制。活例：[Teable](teable/index.md#qa)。
- **粗讲**：几千字，主要功能各一个板块，展示机制、prompt、源码、配置或状态文件，按需实跑。活例：[wenai](wenai/index.md)。
- **细讲**：从 baseline 的具体问题出发，沿功能线对照源码、验证效果与设计取舍。活例：[梨园](liyuan/index.md)。
- **写书**：按学习目标组织复刻、对比或实验；从零复刻和做实验落项目，领域对比落文章。要求见调研入口。
- **自有**：自己开发的项目照[使用 wiki 管理项目开发](../skills/subwiki/index.md)带的子 wiki，文档写在项目自己的仓库里，整个目录照[吸纳子 wiki](../skills/subwiki/absorb.md)拷进来；比细讲更细，管到运维、待办和接口参考，目录归项目，不在这里改。
- **原地升级**：概要、粗讲、细讲沿用同一个目录和入口 URL；粗讲起将版本、实验与改动集中放[维护](../maintenance/index.md#projects)，同来源已有记录的复用。

## 按领域 { #projects }

### 知识库

- [wiki 介绍](wiki/index.md) —— 这个 wiki 自己的事：[目标与计划](wiki/roadmap.md)、[怎么当远程 skill 用](wiki/everything-skill.md)、[板块怎么分](wiki/sections.md)、用到的技术一项一页（[对象存储部署](wiki/cos-deploy/index.md)、[自建 git-lfs 后端](wiki/git-lfs.md)、[打码](wiki/age-mosaic.md)），文末能力时间线按日期列出在 Zensical 之上加过的每项功能，每条写问题、一句话方案和当时的需求原话
- [Docmost](docmost/index.md) —— 概要：不是一个人用的在线记事本，是自托管的团队 wiki；主路径是每页一份 Yjs 文档，经 Hocuspocus 实时合并多人改动，停笔 10 秒连同 JSON 和纯文本一起落库；开源版模型不参与，AI 在闭源 ee 子模块；追问两条：不是 Office 套件，Bases 要付费、ppt 只有演示模式；和 git 仓库加 Zensical 比，差在谁来写、谁来读
- [TiddlyWiki](tiddlywiki/index.md) —— 概要：整个 wiki 可以只是一个 HTML 文件；打开时从文件里的 JSON 读出全部 tiddler，内核和界面也是 tiddler；存盘把模板渲染成新文件，浏览器里兜底是下载副本，写回原文件靠服务器或扩展
- [DeepTutor](deeptutor/index.md) —— 细讲：领域是 AI 辅导，以「聊天网页加一个 PDF、再加一句当老师的 prompt」为 baseline，按知识库、一轮对话的运行时、学习模式流水线、精通路径、Book 引擎、沉浸阅读与视频、记忆、学习空间八条功能线讲问题和功能，每步配源码模版和实跑效果，每个界面配一个照源码做的自动播放仿真 demo；重心是「什么时候算学会」由程序的硬门算，不由模型说了算

### AI 角色扮演

- [梨园 Liyuan](liyuan/index.md) —— 细讲：领域是 AI 角色扮演，它把角色扮演从一次生成改成 agent 循环；以网页版 ChatGPT 为 baseline，按设定、状态、长对话、分支、正文、定制、数据七条功能线讲问题和功能，每步配源码模版和实跑效果，结论是能搬走的设计
- [酒馆 SillyTavern](sillytavern/index.md) —— 细讲：领域是 AI 角色扮演，它把网页版 ChatGPT 的一段 system prompt 换成每轮重拼的上下文；按角色卡、世界书、现拼 prompt、喂各种模型、重来分叉、聊久了、群聊、自加规则八条功能线讲问题和功能，每步配源码模版和实跑效果，结论是能搬走的设计
- [PawzoChat](pawzochat/index.md) —— 概要：和梨园、酒馆不是一类，不是角色扮演前端，是把角色接进微信、QQ 当联系人的 AI 伙伴引擎；只借酒馆的卡格式，主路径是连发停 7 秒才合成一轮、回复按反斜线切成几条气泡
- [wenai](wenai/index.md) —— 粗讲：按会话规则、分类档案、文件记忆、发送后落盘、统计和生图分工讲清设计；附过滤后的 prompt、记忆文件示例与 DeepSeek 跨会话对照
- [Eidolon-SC](eidolon-sc/index.md) —— 粗讲：和《偶像大师 闪耀色彩》偶像打字、打电话的 AI 伙伴，不是数字人；讲 prompt 怎么排、日语原声配字幕的分段流式、判断模型定查不查资料、记忆标着对谁说的、好感度、每轮现拼的此刻和通话，附 Jev、DeepSeek 实跑

### Agent 与评测

- [DeepSeek Harness](deepseek-harness/index.md) —— 细讲：DeepSeek Harness 拆解：领域是 agent harness，以 pi 为 baseline，按插件、会话日志、拼 prompt、压缩、工具与沙箱、多 agent 六条线讲问题和功能，配源码模版和实跑；重心是请求从会话日志现算
- [Trellis](trellis/index.md) —— 细讲：Trellis 拆解：领域是 AI 编码工作流框架，以裸用 Claude Code 加一份 CLAUDE.md 为 baseline，按会话开始、每轮提醒、派子代理、收尾沉淀、多平台五条线讲每个功能什么时候触发、注入什么 prompt，附中译；重心是 hook 按任务状态现拼提示，状态只由脚本改
- [OpenAI Evals](openai-evals/index.md) —— 细讲：OpenAI Evals 拆解：领域是大模型评测框架，以 for 循环评测脚本为 baseline，按登记、判分、被测对象、多轮、跑和记五条线讲问题和功能，配源码模版；重心是一个 eval 等于数据加 YAML 里选一个模板类
- [Prompt Optimizer](prompt-optimizer/index.md) —— 概要：不是提示词库，是提示词工作台；主路径是按模板取一段改写指令，把原 prompt 当材料交给你配的模型改写，再让模型打分、两两比较、按三档回炉；追问一条：和本 wiki 收 prompt、出 prompt 的方式差在哪
- [搭建 AI 助手](ai-assistant/index.md) —— 给常驻 Agent 接输入输出通道；已落地的第一条是[不装邮件服务、自己在 25 端口说 SMTP](ai-assistant/mail-intake.md)，第二条是 [Caddy 换 key 的 API 中转](ai-assistant/api-gateway.md)（已接 DeepSeek）
- [DeepSeek 视频问答](deepseek-video-rag/index.md) —— 概要：给 agent 挂的 skill，模型不收视频，就把录像拆成带时间标签的帧逐帧做卡片、拼成 30 秒一段；提问时 TF-IDF 粗筛、模型挑段、开推理深读，答案带时刻，准不准由人回放片段核对
- [基础调用](basic-calls/index.md) —— 直接调大模型 API 碰到的边界情况，一个问题一篇实测报告；已有 [DeepSeek 插话拼接](basic-calls/deepseek-interrupt.md)：玩家在 AI 出正文、思考、等工具时插话，只有三种拼法会 400

### 数字人

- [Mynah](mynah/index.md) —— 粗讲：开源实时数字人，回复语音边合成边驱动一张脸推到浏览器；先讲脸怎么动——三种口型引擎、贴回半身画布、烘焙待机与动作、从视频挑基底帧，再讲语音轮次、本能层、给 Agent 一张脸，最后几个工程问题

### 视频

- [Vibe 知识短片](vibe-knowledge-film/index.md) —— 粗讲：一个让 AI 做无旁白字幕科普片的 skill；重心是讲解设计 —— 同一段《折叠》做坏和重做的两版差在哪，六种画法和哪些句子不画，给概念找形象，分镜表一路管到 film.js，再看着截图改；引擎和两套外观只交代主路径

### 输入法

- [犀术IME](xsime/index.md) —— 概要：五端中文输入法，编码交给 Rime，加了上屏前的暂存区 Buffer：字先停下给 AI 改写，再一块块发回原输入框，焦点换了就拦下；另有模型猜整句的意识流输入、存剪贴板和密码的 Capsule、收外部推送的 Mailbox

### 开发工具

- [Teable](teable/index.md) —— 概要：不是又一个在线表格，是套了表格外壳的 Postgres；程序管结构和联动计算，模型只填 AI 字段；重心是改一格后跨表连锁重算；追问两条：更像 Airtable，计算字段不靠触发器、在应用层算
- [Coolify](coolify/index.md) —— 概要：和 Podman 不在一层，它不是容器引擎，是坐在 Docker 之上的自托管 Heroku；主路径是 SSH 进目标机起 helper 容器构建镜像，用带 Traefik label 的 compose 拉起
- [Pyodide](pyodide/index.md) —— 概要：不是把 Python 翻译成 JS，是把 CPython 解释器编译成 WebAssembly；Python 的 import 是同步的、下载只能异步，所以包要先 loadPackage 解进内存文件系统，.so 提前 dlopen
- [Frappe Gantt](frappe-gantt/index.md) —— 概要：给网页用的甘特图组件，只画图、改内存里的任务，不存也不排期；主路径是日期和像素按列宽互换，拖一条任务时依赖它的下游跟着平移，存回后端靠 on_date_change 交给用的人
- [Hairline](hairline/index.md) —— 概要：33 张会回应指针的等距线稿交互插图，给网页用；每个实体只画轮廓和一道折痕，板子从远到近互相遮挡，指针反投影到地面驱动弹簧，全页共用一个离屏就睡的帧循环；仓库另带一个让 AI 在同一引擎上画新图形的 skill
- [牛牛便利贴](clipboard/index.md) —— 自有：牛牛便利贴的项目文档：家里几个人共用的几块白板，跑在 EdgeOne Makers 上，用来在设备之间传东西、记待办，也给 AI 开了读写接口；入口带一段现状快照，从这里走到需求、给 AI 的接口说明、运维、开发、时间线和待办

### 硬件

- [让 Kindle 常显一块 Token 看板](kindle-dashboard/index.md) —— 墨水屏的两条硬约束（刷新有代价、只有 16 级灰）反推出的整套设计；附[越狱与显示通道实操](kindle-dashboard/reference/jailbreak.md)、[上报接口交接](kindle-dashboard/reference/report-api.md)与[决策日志](kindle-dashboard/reference/decision-log.md)

### 演示

- [会动的网页 PPT 是怎么做出来的](animated-ppt/index.md) —— 关键帧图 + 首尾帧视频 + 滚动叙事引擎，附最深的坑（all-intra 重编码）和可复用的[工程手册](../skills/writing/deck.md)
