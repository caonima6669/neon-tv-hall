#!/usr/bin/env bash
# 只部署线上需要的静态文件：index.html + assets/
set -euo pipefail
cd "$(dirname "$0")"
rm -rf ./dist
mkdir -p ./dist
cp index.html ./dist/
cp -R assets ./dist/
CLOUDFLARE_API_TOKEN=$(cat ~/.cf_token) \
CLOUDFLARE_ACCOUNT_ID=304744fef9600141d59ce00f5a5e0a95 \
  ~/.npm-global/bin/wrangler pages deploy ./dist --project-name neon-tv-hall --branch main --commit-dirty=true
