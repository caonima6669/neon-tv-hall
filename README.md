# 霓虹电视厅（NEON TV HALL）

纯静态双端直播电视厅：咪咕视频官方直播页 + 官方地方台官网 iframe 直连，无 Worker、无 Pages Functions、无代理，所有页面素材本地化在仓库 `assets/` 里。电脑端三栏大屏，手机端两列频道卡 + 底部五键遥控条。

- 线上（Cloudflare Pages）：https://neon-tv-hall.pages.dev
- 自定义域名：https://tv.tv8.us.ci
- 修改备忘（结构、频道配置、部署、踩坑）：见 [霓虹电视厅.md](./霓虹电视厅.md)

## 目录结构

```
index.html                  单页入口（PC 三栏 + 手机端结构、SVG 图标、频道抽屉）
assets/
  css/app.css               双端样式（900px 断点；PC 三栏 / 手机两列 + 底部 Dock）
  js/config.js              频道配置：MIGU_LIVE（90 个咪咕频道）+ LOCAL_LIVE（24 个官方地方台）
  js/app.js                 频道构建、渲染、搜索、收藏、iframe 裁剪、播放状态
  player-poster.svg         首屏 / 频道卡海报（日落雪山）
  favicon.svg               霓虹电视图标
test_local.py               本地冒烟测试（Playwright，双端检查）
霓虹电视厅.md               修改备忘
```

## 本地预览

```bash
cd ~/neon-tv-hall
python3 -m http.server 8140 --bind 127.0.0.1
# 浏览器打开 http://127.0.0.1:8140/
```

本地冒烟（自己起 8141 端口、自动验双端并截图到 `.shots/`）：

```bash
cd ~/neon-tv-hall
python3 test_local.py
```

## 部署（GitHub + Cloudflare Pages）

```bash
cd ~/neon-tv-hall
git add -A && git commit -m "…" && git push        # SSH 密钥，GitHub caonima6669
CLOUDFLARE_API_TOKEN=$(cat ~/.cf_token) CLOUDFLARE_ACCOUNT_ID=304744fef9600141d59ce00f5a5e0a95 \
  ~/.npm-global/bin/wrangler pages deploy . --project-name neon-tv-hall --branch main --commit-dirty=true
```

- `--branch main` 才是 production；`neon-tv-hall` 是独立 Pages 项目，和 `kuanghai-arcade`、`xiaoyao` 分开。
- 页面不调用任何 Worker / Functions；静态资源本地化，只有点播放后才直连官方 iframe。
- 自定义域名 `tv.tv8.us.ci` 需要 DNS 里有一条 CNAME：`tv` → `neon-tv-hall.pages.dev`（Proxied）；`~/.cf_token` 没有 DNS 编辑权限时需在 Cloudflare 面板补。
