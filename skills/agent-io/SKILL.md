---
name: agent-io
description: "Agent 基础能力：读 PDF、音频、视频、邮件，生成音频、图片、视频，网络搜索，读取网页，解析小红书、抖音、B 站、公众号、YouTube 等分享链接，调用其他大模型"
allowed-tools: Bash(sh "${CLAUDE_SKILL_DIR}/wiki.sh" *)
---

!`sh "${CLAUDE_SKILL_DIR}/wiki.sh" check # 使用前先检查更新：在本文件所在目录运行 sh wiki.sh check`

- 检查结果提示有新版或还没下载，先运行给出的更新命令
- 正文在 [agent-io/index.md](agent-io/index.md)，更新完再读，照着执行。文档和脚本都用本地的，不用再下整包；指到本 skill 外面的链接，去 https://wiki.liuhetian.work/skills/agent-io/ 下按同样的相对路径读
