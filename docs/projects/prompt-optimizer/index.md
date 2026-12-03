---
description: "Prompt Optimizer 概要：不是提示词库，是提示词工作台；主路径是按模板取一段改写指令，把原 prompt 当材料交给你配的模型改写，再让模型打分、两两比较、按三档回炉；追问一条：和本 wiki 收 prompt、出 prompt 的方式差在哪"
---

# Prompt Optimizer：用一段改写指令让模型改你的 prompt

它是提示词工作台，不是提示词库：你给一段 prompt，它交给你自己配的模型改写，再在同一个界面里跑测试、对比优化前后、几个模型并排看。网页、桌面、Chrome 插件、Docker、MCP 都能用，数据默认存在浏览器本地[^repo]。

主路径只有一次调用：按选中的模板取出一段改写指令，把原 prompt 转成 JSON 字符串当材料塞进去、声明不要执行它，发给模型，返回的就是新 prompt。功能靠换模板[^tpl]：系统提示词套 LangGPT 的 Role、Skills、Rules、Workflows 骨架，用户提示词分去模糊词、补参数、拆步骤三档，生图提示词扩成按主体、构图、光线分层的几句话。

好不好也交给模型判：按目标清晰度、歧义控制等维度打分，两两比较测试结果、标出只对当前样例有效的改进，再按不改、小修、重写三档回炉。它只管改写和评测，不懂具体领域；领域知识、模型和 key 由用的人带。

## 追问 { #qa }

### 和本 wiki 收纳的 prompt 和生成 prompt 方式什么差异？ { #vs-wiki }

前提相反：它认为 prompt 写得越完整、越结构化越好，让模型扩写、再让模型打分来验证；本 wiki 认为好 prompt 来自领域知识和实测，让模型改写反而会丢掉实测过的细节。

- **知识放哪**：它在通用的改写指令里；本 wiki 在领域数据和守则里 —— [手绘风格出图](../../skills/handdraw/index.md#activation)按编号从画风、版式、主题色库里拼，画法特征要求逐字照抄，不让模型改写
- **写成什么样**：它的系统提示词模板套 LangGPT 骨架，分析版要求每节凑满 5 条；本 wiki 收[对话提示词](../../skills/chat-prompts/index.md)时专门删掉了「# Role：」开头，给 agent 的[短句](../../skills/coding-prompts/agent-lines.md)只有一两行
- **怎么验证**：它让模型打分、两两比较；本 wiki 靠真跑 —— Gallery 每条 prompt 配实测样图，[自己跑通的 prompt](../../skills/wiki-guide/skill.md#own-prompt)把实测那次的值留作填空的提示
- **调用次数**：它评估一轮要调好几次模型；本 wiki 能用脚本的机械活不交给模型，活例[小说转漫剧](../../skills/video-gen/novel-to-comic-drama/index.md#pipeline)

本 wiki 里和它同类的只有[提示炼金](../../skills/chat-prompts/prompt-refine.md)一段，十来行，没有评测。值得借的是它生图模板里的约束保真清单：不许把「4:5 竖版」改成「竖构图」，变量、比例、文字、禁止项改写后必须还在[^img]。

[^repo]: [linshenkx/prompt-optimizer](https://github.com/linshenkx/prompt-optimizer/tree/0d787555a39223c3fa4b57c77191aba349aef589)，AGPL-3.0，读的是 develop 分支 commit `0d78755`，2026-11-28 读。
[^tpl]: [default-templates](https://github.com/linshenkx/prompt-optimizer/tree/0d787555a39223c3fa4b57c77191aba349aef589/packages/core/src/services/template/default-templates)，同一 commit，中英各一份。
[^img]: [general-image-optimize.ts](https://github.com/linshenkx/prompt-optimizer/blob/0d787555a39223c3fa4b57c77191aba349aef589/packages/core/src/services/template/default-templates/image-optimize/text2image/general-image-optimize.ts)，同一 commit。
