# 霓虹电视厅（NEON TV HALL）

纯静态双端直播电视厅：咪咕视频官方直播页 + 官方地方台官网 iframe 直连，无 Worker、无 Pages Functions、无代理，所有页面素材本地化在仓库 `assets/` 里。电脑端三栏大屏，手机端两列频道卡 + 底部五键遥控条；双端固定一屏、不出现页面滚动条，频道区内部滚动（隐藏滚动条）。

内置换肤：原版「霓虹原版」+ 6 套双端皮肤（1 午夜胶片 / 2 晨雾玻璃 / 3 纸感编辑部 / 4 未来白 / 5 泳池日落 / 6 画廊赤陶）。顶栏「换肤」按钮打开抽屉；6 款新皮肤每日 0 点自动轮换，手动选择当日生效、次日恢复自动，抽屉内「每日自动」可复位；支持 `?skin=1..6` 直达，纯本地 localStorage，不走请求。

- 线上（Cloudflare Pages）：https://neon-tv-hall.pages.dev
- 自定义域名：`tv.tv8.us.ci`（已绑定到 Pages 项目，待补 DNS 后生效；当前请先用 pages.dev）
- 修改备忘（结构、频道配置、部署、踩坑）：见 [霓虹电视厅.md](./霓虹电视厅.md)

## 目录结构

```
index.html                  单页入口（PC 三栏 + 手机端结构、SVG 图标、频道抽屉）
assets/
  css/app.css               原版双端样式（900px 断点；PC 三栏 / 手机两列 + 底部 Dock）
  css/skins.css             6 套皮肤样式（html[data-tv-skin="1..6"] 作用域，含手机端适配）
  js/config.js              频道配置：MIGU_LIVE（90 个咪咕频道）+ LOCAL_LIVE（24 个官方地方台）
  js/app.js                 频道构建、渲染、搜索、收藏、iframe 裁剪、播放状态
  js/skins.js               换肤逻辑：抽屉 7 卡、切换、当日手动记忆、每日自动轮换、?skin=N
  skins/preview-0..6.jpg    换肤抽屉缩略图（原版 + 6 套效果图，本地文件）
  fonts/tv-serif-*.woff2    皮肤衬线标题本地字体子集（Noto Serif SC）
  player-poster.svg         首屏 / 频道卡海报（日落雪山）
  favicon.svg               霓虹电视图标
test_local.py               原版本地冒烟（Playwright，双端功能）
test_skins.py               换肤冒烟（7 套皮肤双端截图、1440×900/1366×768 不溢出、切换/记忆/每日自动轮换）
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
python3 test_skins.py
```

## 部署（GitHub + Cloudflare Pages）

```bash
cd ~/neon-tv-hall
git add -A && git commit -m "…" && git push        # SSH 密钥，GitHub caonima6669
bash deploy.sh    # 只打包 index.html + assets/ 到 dist/ 再部署，文档/测试/截图不进线上
```

- `--branch main` 才是 production；`neon-tv-hall` 是独立 Pages 项目，和 `kuanghai-arcade`、`xiaoyao` 分开。
- 页面不调用任何 Worker / Functions；静态资源（含 6 套皮肤预览图与衬线字体子集）本地化，换肤零请求，只有点播放后才直连官方 iframe。
- 咪咕直播 iframe 按旧版裁切（`height:121.57%` + `translateY(-17.75%)`），只显示 16:9 播放器并裁掉顶部 logo/导航栏；咪咕播放器自带的 30 秒前贴片广告属于其跨域 iframe 内部内容，纯静态无法去掉。
- 自定义域名 `tv.tv8.us.ci` 待补 DNS：Cloudflare 面板给 `tv8.us.ci` 加一条 CNAME，`tv` → `neon-tv-hall.pages.dev`（Proxied）；`~/.cf_token` 没有 DNS 编辑权限时只能在面板手动补。
