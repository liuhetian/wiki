---
description: "要把一个网站发到线上时用：按纯静态、口令站、有服务三种挑路线，带视频等大文件的公开站走私有 COS 桶加 CDN 加用量封顶，其余走 EdgeOne Makers；每条路线几页步骤，配脚本；另有子账号按前缀授权、限时分享地址两页"
---

# 网站部署

不用服务器把网站发到线上：文件放 EdgeOne Makers 或私有 COS 桶，前面由平台挡着。先按站的样子挑路线，再读对应的页：

| 要发的站 | 放哪 | 照着读 |
|---|---|---|
| 纯静态，谁都能看，单个文件不超过 25 MB、总量不超过 5 GB | Makers 静态文件 | [建项目与部署](reference/deploy.md) → [绑域名与 HTTPS](reference/domain.md) |
| 纯静态，谁都能看，有视频这类大文件 | 私有 COS 桶，前面接 CDN | [公开站](reference/public-site.md) |
| 口令站：输密码才能看 | 私有 COS 桶，Makers 边缘函数验密码后读 | [全站上锁](reference/site-lock.md) |
| 有服务：页面加接口 | Makers 静态文件加边缘函数，数据放 Blob | 建项目与部署 → 绑域名与 HTTPS → [边缘函数的限制](reference/functions.md) → [Blob 存储](reference/blob.md) |

几条路线都守的规矩：

- **桶一律私有读，文件原样上传不加密**：公开站也一样，公开的是前面那层域名，不是桶
- **一个站一个桶**，存原件的桶另算
- **公开入口必须有用量上限**：Makers 免费版额度用完自己停、不计费；CDN 必须配用量封顶
- **每把密钥只给它要用的那段路径和动作**：线上只读、部署读写删、存原件读写不删，见[子账号按前缀授权](reference/keys.md)
- **主账号密钥只在本机脚本里用**，放环境变量 `TENCENTCLOUD_SECRET_ID`、`TENCENTCLOUD_SECRET_KEY`，不写进任何项目

要把私有桶里的一个文件临时给别人或给 AI 看：[限时分享地址](reference/share-link.md)。

脚本在 `scripts/`，依赖写在 `package.json`，先在 skill 目录 `npm install`。

<div class="zx-no-copy" markdown>

---

维护记录：[从哪来、为什么这么选、实测过什么](../../maintenance/skills/site-deploy.md)。正常使用不用看，出问题再看。

</div>
