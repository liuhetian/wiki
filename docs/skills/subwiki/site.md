---
description: "把项目 docs/ 挂成可双读的 wiki 站点时用（可选）：/wiki/ 双路径约定、zensical.toml 配置、构建与镜像命令、服务挂载规则和 EdgeOne 边缘函数特例"
---

# wiki 部署约定

项目做完以后 AI 也要来用它（读接口、调接口）时，由项目自己的服务进程把 `docs/` 挂成一个 wiki 站点；只给开发项目的 AI 看仓库文件的，不需要做这一步。

服务只监听一个端口，不依赖 nginx。wiki 只占 `/wiki/` 一个前缀，其他路径都归服务自己：

| 路径 | 内容 |
|---|---|
| `/wiki/x/` | 给人看的页面，构建产物 `site/x/index.html` |
| `/wiki/x.md` | 给 AI 读的源文件，`site/x.md` |

## 配置 `zensical.toml`

放在项目根目录：

- **`site_url`**：写服务对外地址加 `/wiki/`，和挂载前缀一致；地址只写这一处
- **`use_directory_urls = true`**：让页面占 `x/index.html`，把 `x.md` 空出来给源
- **`nav` 写全**：主 wiki 吸纳时照它排顺序
- **按需开语法扩展**：折叠开 `pymdownx.details`，选项卡开 `pymdownx.tabbed`，提示框开 `admonition`（没开也能构建通过，只是退化成普通文字）
- **不开 macros 和 smarty**：用到[动态数据](live.md)时，前者会吃掉 `{{ }}`，后者会把直引号换成弯引号

## 构建

项目自己构建站点，主 wiki 只拷 `docs/` 源文件。固定两步：

1. `zensical build` 生成 `site/`（会清空 `site/`，必须在第一步）
2. 把 `docs/` 下的 `.md` 按原目录结构复制进 `site/`：

    ```bash
    rsync -a --exclude='.*/' --include='*/' --include='*.md' --exclude='*' --prune-empty-dirs docs/ site/
    ```

需要给 `<head>` 补 `<link rel="alternate">` 并顺带查死链时，直接拿现成脚本：

- [后处理脚本](scripts/postbuild.py)（连同 [`placeholders.py`](scripts/placeholders.py) 一起拿）
- [构建脚本](scripts/deploy.sh)（把三步串起来，放哪由项目定）

## 服务挂载规则

- **现读 `site/`**：每次请求直接读磁盘，构建完立即生效、不用重启
- **`.md` 响应头**：返回 `text/markdown; charset=utf-8`，同时支持 `HEAD`（部分抓取器先发 HEAD 检查类型）
- **目录补斜杠**：`/wiki/x` 是目录时重定向到 `/wiki/x/`，否则页面内相对链接全部解析错
- **限制在 `site/` 内**：路径规范化后必须仍在 `site/` 下，防止 `../` 越界读其他文件
- **404 归服务自己**：`/wiki/` 之外找不到的路径返回服务自己的 404

## EdgeOne Makers 等边缘平台特例

边缘平台没有「服务进程」：HTML 页面由平台直接当静态文件发，只有 `.md` 落到函数。先读[边缘函数的限制](../site-deploy/reference/functions.md)：

- `.md` 原文打进函数包
- 函数按文件夹分派请求，接口和 `.md` 共用最顶层入口，别给 wiki 另开入口
