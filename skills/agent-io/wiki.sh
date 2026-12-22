#!/bin/sh
# 装在本地的 wiki skill：check 比较版本，update 下载最新整包。
# 版本就是整包的 ETag，服务器自动给；装的是哪一版由 update 记进 .version（ETag 和上传日期）。
# 每个 skill 一份，只改下面这个地址。
url=https://wiki.liuhetian.work/skills/agent-io/agent-io.tar.gz

name=$(basename "$url" .tar.gz)
dir=$(cd "$(dirname "$0")" && pwd) || exit 1

# 响应头 → 「ETag 上传日期」，日期写成 2026-11-06（GMT）
version() {
  tr -d '\r"' | awk '
    tolower($1) == "etag:" { tag = $2 }
    tolower($1) == "last-modified:" {
      m = (index("JanFebMarAprMayJunJulAugSepOctNovDec", $4) + 2) / 3
      day = sprintf("%s-%02d-%02d", $5, m, $3)
    }
    END { if (tag == "" || day == "") exit 1; print tag, day }'
}

case "$1" in
check)
  # 查不到也正常退出：Claude Code 里这条命令失败会中止整个 skill，断网时本地的照样能用
  have=; day=
  [ -f "$dir/.version" ] && read -r have day < "$dir/.version"
  if ! head=$(curl -fsSIL -m 5 "$url" 2>&1) || ! latest=$(printf '%s\n' "$head" | version); then
    echo "$name 没查到线上版本：$(printf '%s\n' "$head" | tail -n 1)"
    if [ -n "$have" ]; then echo "先用本地的，$day 上传的版本，可能是旧的"; else echo "本地还没有内容，联网后运行：sh \"$dir/wiki.sh\" update"; fi
  elif [ "$have" = "${latest% *}" ]; then
    echo "$name 已是最新（$day 上传）"
  else
    if [ -n "$have" ]; then echo "$name 有新版（线上 ${latest#* } 上传，本地装的是 $day 的）"; else echo "$name 还没下载内容（线上 ${latest#* } 上传）"; fi
    echo "更新命令：sh \"$dir/wiki.sh\" update"
  fi
  ;;
update)
  # 解压成功才替换旧内容、记版本，中途失败本地那份不动
  tmp=$(mktemp -d "$dir/.update.XXXXXX") || exit 1
  trap 'rm -rf "$tmp"' EXIT
  curl -fsSL -m 300 -D "$tmp/head" -o "$tmp/pack" "$url" &&
    latest=$(version < "$tmp/head") &&
    tar xzf "$tmp/pack" -C "$tmp" && [ -f "$tmp/$name/index.md" ] ||
    { echo "$name 更新失败，本地内容没动" >&2; exit 1; }
  rm -rf "${dir:?}/$name" && mv "$tmp/$name" "$dir/$name" && echo "$latest" > "$dir/.version" || exit 1
  echo "$name 已更新到 ${latest#* } 上传的版本"
  ;;
*)
  echo "用法：sh wiki.sh check | update" >&2
  exit 2
  ;;
esac
