---
name: 文档开发法
description: "自己开发的项目要长期维护时用：文档写在项目的 docs/ 里，六个固定板块讲背景与现状、需求、运维、开发、时间线和待办，由 AI 跟着代码维护；AI 也要来用这个项目时，再由项目的服务把它挂成站点，人读 HTML、AI 读 .md；要在文档里嵌接口的实时数据、要把它收进本 wiki 的项目板块，各有一页可选"
copy_source: true
---

# 文档开发法

自己开发的项目，文档写在仓库的 `docs/` 里、跟着代码一起维护；需要对外提供人机双读时，再由项目服务挂成 wiki 站点。活例：[牛牛便利贴](../../projects/clipboard/index.md)。如果要调用 2 次以上本 skill 中的脚本，直接将[本 skill](subwiki.tar.gz)下载到本地。

## 按需阅读

| 什么时候读 | 读哪页 |
|---|---|
| 动笔写各板块正文、看模板和拆分规则 | [各板块写法与模板](sections.md) |
| 给已经在跑的老项目补齐文档（六步流程） | [从已有项目整理文档](from-existing.md) |
| 写正文时的文风、description 和标准语法 | [本 wiki 写作规范](../wiki-guide/index.md)（仅适用[文风](../wiki-guide/index.md#style)、[description](../wiki-guide/index.md#description)、[标准语法](../wiki-guide/index.md#syntax)） |
| 项目需要把 `docs/` 挂成 `/wiki/` 双读站点（可选） | [wiki 部署约定](site.md) |
| 在文档里嵌接口实时返回值（可选） | [动态数据](live.md) |
| 把项目的子 wiki 收进本主 wiki 的「项目」板块（可选） | [吸纳子 wiki](absorb.md) |

## 共同约定 { #contract }

写文档和建站都要守；吸纳进主 wiki 时逐条核对，不符合的退回项目改：

- **放 `docs/` 下**：入口是 `docs/index.md`，每页 frontmatter 写一行 `description`
- **从索引可达**：每页都能从祖先目录的 `index.md` 顺链接走到，AI 不看 nav
- **写相对 `.md` 链接**：写 `../concepts/numbers.md`，不写目录形式（目录形式 AI 拿到 HTML）
- **不链出 `docs/`**：整个目录会被拷走，外部相对链接都会失效
- **链回入口要标源**：有子页链回 `index.md` 时，入口 frontmatter 写 `copy_source: true`
- **只用 Material 标准语法**：折叠、选项卡、提示框、代码注解、表格、脚注、mermaid；不用主 wiki 的[自研组件](../wiki-guide/reference/components.md)
- **避开保留名**：`reference`、`assets`、`scripts` 不当 `.md` 文件名，免得撞同级目录网址
- **守写作规范三节**：文风、description、标准语法照[本 wiki 写作规范](../wiki-guide/index.md)

## 六个板块 { #docs }

固定放在 `docs/`，英文文件名、中文标题，所有项目同名（接口参考、上手指南等另开子目录）：

```text
docs/
  index.md      入口：一句话 + 背景 + 现状（截至 YYYY-MM-DD）+ 文档目录
  requirements  需求：功能和规则应该是什么样，项目以它为准
  ops           部署与日常维护
  dev           架构、代码地图、测试、坑
  timeline      时间线：功能 / 上线 / 事故 / 决策
  todo          要处理的问题，一句话一条
```

各板块按**多久会过期**分工：

| 板块 | 寿命 | 怎么维护 |
|---|---|---|
| `requirements` | 长期有效，人维护 | 人只把关这一个：改功能先改它，代码和其他板块跟着它走 |
| `index.md` | 快照 | 现状标题写「截至 YYYY-MM-DD」，每次更新整节重写 |
| `ops` `dev` | 长期有效 | 跟着代码改，只改已经不成立的地方 |
| `timeline` | 只追加 | 旧条目不改，新条目加在后面 |
| `todo` | 长期有效 | 做完就删，不打勾留着 |

从零开发的项目边做边写，每个板块的具体写法和模板见[各板块写法与模板](sections.md)；给老项目补文档走[从已有项目整理文档](from-existing.md)。

## 让以后的 agent 记得 { #remember }

以后进仓库干活的 agent 不会读到本页，把下面四行写进项目根的 `CLAUDE.md` 或 `AGENTS.md`（不把文档正文塞进去）：

```markdown
## 文档

- 项目文档在 `docs/`，入口 `docs/index.md`。功能和规则以需求为准，改功能先改它
- 文档照 <本页的网址> 的约定写，动 `docs/` 之前先读
- 改了 `docs/` 要重新构建并部署 wiki：`<构建和部署的命令>`；部署项目时 wiki 一起上线
- 增删了页面，提醒我让主 wiki 重新吸纳一遍
```

最后一行只在这份 wiki 已被主 wiki 收录的项目里写。

<div class="zx-no-copy" markdown>

---

维护记录：[从哪来、改了什么](../../maintenance/skills/subwiki.md)。正常使用不用看，出问题再看。

</div>
