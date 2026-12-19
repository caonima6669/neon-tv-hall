#!/usr/bin/env python3
"""霓虹电视厅换肤冒烟：6 套新皮肤双端截图、无横向滚动、预览图/字体本地加载、切换、每日自动轮换与持久化。"""
import datetime
import functools
import http.server
import json
import os
import threading
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
PORT = 8146
CHROME = "/opt/vm/preinstall/ms-playwright/chromium-1169/chrome-linux/chrome"
NAMES = ["霓虹原版", "午夜胶片", "晨雾玻璃", "纸感编辑部", "未来白", "泳池日落", "画廊赤陶"]
ANCHOR = datetime.date(2026, 12, 19)
EXPECTED_AUTO = str((datetime.date.today() - ANCHOR).days % 6 + 1)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def start_server():
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def stub_external(route):
    if route.request.url.startswith(f"http://127.0.0.1:{PORT}/"):
        route.continue_()
    else:
        route.fulfill(status=200, content_type="text/html; charset=utf-8", body="<html>STUB</html>")


def assert_inside(pg, label):
    """播放器、当前频道栏、底部遥控条不能超出视口；页面本身不能滚动。"""
    data = pg.evaluate("""(() => {
      const rect = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return b.width > 0 ? {l:b.left,t:b.top,r:b.right,b:b.bottom} : null; };
      return { doc:[document.documentElement.scrollWidth, document.documentElement.clientWidth, document.documentElement.scrollHeight, innerHeight],
        player: rect('#playerShell'), now: rect('.now-bar'), dock: rect('#mobileDock') };
    })()""")
    w, h = pg.viewport_size["width"], pg.viewport_size["height"]
    assert data["doc"][0] == data["doc"][1] and data["doc"][2] == data["doc"][3], f"{label}: page scrolls {data['doc']}"
    for key in ("player", "now", "dock"):
        r = data[key]
        if not r:
            continue
        assert r["l"] >= -1 and r["t"] >= -1 and r["r"] <= w + 1 and r["b"] <= h + 1, f"{label}: {key} out of viewport {r}"
    return data


def main():
    srv = start_server()
    base = f"http://127.0.0.1:{PORT}/"
    shots = ROOT / ".shots"
    shots.mkdir(exist_ok=True)
    launch_args = {"headless": True, "args": ["--no-sandbox"]}
    if os.path.exists(CHROME):
        launch_args["executable_path"] = CHROME
    with sync_playwright() as p:
        browser = p.chromium.launch(**launch_args)

        # 桌面：6 套新皮肤 + 1440×900 与 1366×768 两档高度
        for w, h in [(1440, 900), (1366, 768)]:
            ctx = browser.new_context(viewport={"width": w, "height": h})
            pg = ctx.new_page()
            errors, local_fail = [], []
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            pg.on("response", lambda r: local_fail.append(f"{r.status} {r.url}") if r.url.startswith(base) and r.status >= 400 else None)
            pg.route("**/*", stub_external)
            for skin in range(1, 7):
                pg.goto(f"{base}?skin={skin}", wait_until="networkidle")
                time.sleep(0.35)
                assert pg.locator("html").get_attribute("data-tv-skin") == str(skin)
                assert pg.locator("#tvSkinBtn").is_visible(), "换肤按钮应在顶栏"
                data = assert_inside(pg, f"pc skin{skin} {w}x{h}")
                assert data["player"]["r"] - data["player"]["l"] >= 600, f"skin{skin} 播放器过小: {data['player']}"
                if w == 1440:
                    pg.screenshot(path=str(shots / f"skin{skin}_pc.png"))
            assert not errors, errors
            assert not local_fail, local_fail
            ctx.close()

        # 桌面交互：换肤抽屉、7 张卡、切换、localStorage 记忆、URL 覆盖、Esc 关闭
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        pg = ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.route("**/*", stub_external)
        pg.goto(base, wait_until="networkidle")
        time.sleep(0.3)
        assert pg.locator("html").get_attribute("data-tv-skin-mode") == "auto"
        assert pg.locator("html").get_attribute("data-tv-skin") == EXPECTED_AUTO, EXPECTED_AUTO
        pg.click("#tvSkinBtn")
        time.sleep(0.35)
        assert pg.locator("#tvSkinAuto").is_visible(), "抽屉应有每日自动按钮"
        assert "is-open" in (pg.locator("#tvSkinDrawer").get_attribute("class") or "")
        assert pg.locator("#tvSkinGrid .tv-skin-card").count() == 7
        labels = pg.locator("#tvSkinGrid .tv-skin-name").all_inner_texts()
        for i, name in enumerate(NAMES):
            assert name in labels[i].replace("\n", ""), (labels[i], name)
        pg.screenshot(path=str(shots / "skin_drawer_pc.png"))
        pg.locator('#tvSkinGrid [data-skin="5"]').click()
        time.sleep(0.35)
        assert pg.locator("html").get_attribute("data-tv-skin") == "5"
        assert pg.locator("html").get_attribute("data-tv-skin-mode") == "manual"
        assert pg.evaluate("localStorage.getItem('neon_tv_skin')") == "5"
        manual = json.loads(pg.evaluate("localStorage.getItem('neon_tv_skin_manual')"))
        assert manual == {"id": "5", "day": datetime.date.today().isoformat()}
        pg.goto(base, wait_until="networkidle")
        time.sleep(0.3)
        assert pg.locator("html").get_attribute("data-tv-skin") == "5", "手动皮肤应被记住"
        assert pg.locator("html").get_attribute("data-tv-skin-mode") == "manual"
        pg.goto(base + "?skin=6", wait_until="networkidle")
        time.sleep(0.25)
        assert pg.locator("html").get_attribute("data-tv-skin") == "6", "?skin= 应优先"
        # 换肤不破坏原有搜索 / 收藏 / 播放 / 全部频道抽屉
        pg.click('#groupNav [data-group="sat"]')
        time.sleep(0.15)
        assert pg.locator("#railCount").inner_text() == "22 个"
        pg.fill("#searchInput", "CCTV5")
        time.sleep(0.15)
        assert pg.locator("#railCount").inner_text() == "2 个频道"
        pg.locator("#channelGrid .channel-card").first.click()
        time.sleep(0.15)
        assert pg.locator("#nowTitle").inner_text() == "CCTV-5 体育"
        pg.click("#btnFav")
        time.sleep(0.1)
        assert pg.locator("#favBadge").inner_text() == "1"
        pg.click("#railMore")
        time.sleep(0.35)
        assert "is-open" in (pg.locator("#drawer").get_attribute("class") or "")
        pg.click("#drawerClose")
        time.sleep(0.3)
        pg.click("#tvSkinBtn")
        time.sleep(0.25)
        pg.keyboard.press("Escape")
        time.sleep(0.25)
        assert "is-open" not in (pg.locator("#tvSkinDrawer").get_attribute("class") or "")
        pg.click("#tvSkinBtn")
        time.sleep(0.2)
        pg.click("#tvSkinAuto")
        time.sleep(0.25)
        assert pg.locator("html").get_attribute("data-tv-skin-mode") == "auto"
        assert pg.locator("html").get_attribute("data-tv-skin") == EXPECTED_AUTO
        assert pg.evaluate("localStorage.getItem('neon_tv_skin_manual')") is None
        assert pg.evaluate("localStorage.getItem('neon_tv_skin')") is None
        assert not errs, errs
        ctx.close()

        # 手机：7 套皮肤（含原版）390×844 截图、无横向滚动、列表内部滚动、Dock 可用
        mctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        m = mctx.new_page()
        merrs, mlocal = [], []
        m.on("pageerror", lambda e: merrs.append(str(e)))
        m.on("console", lambda x: merrs.append(x.text) if x.type == "error" else None)
        m.on("response", lambda r: mlocal.append(f"{r.status} {r.url}") if r.url.startswith(base) and r.status >= 400 else None)
        m.route("**/*", stub_external)
        for skin in range(0, 7):
            m.goto(f"{base}?skin={skin}", wait_until="networkidle")
            time.sleep(0.35)
            assert m.locator("html").get_attribute("data-tv-skin") == str(skin)
            data = assert_inside(m, f"mobile skin{skin}")
            assert data["player"]["r"] - data["player"]["l"] >= 300, f"mobile skin{skin} player too small: {data['player']}"
            grid = m.evaluate("(() => { const el = document.getElementById('channelGrid'); return [el.clientHeight, el.scrollHeight, getComputedStyle(el).overflowY]; })()")
            assert grid[1] > grid[0] and grid[2] == "auto", f"mobile skin{skin} channel grid should scroll: {grid}"
            m.screenshot(path=str(shots / f"skin{skin}_m.png"))
        # 手机换肤抽屉 + 点击切换 + Dock 翻台
        m.goto(base + "?skin=4", wait_until="networkidle")
        time.sleep(0.3)
        m.tap("#tvSkinBtn")
        time.sleep(0.35)
        assert "is-open" in (m.locator("#tvSkinDrawer").get_attribute("class") or "")
        assert m.locator("#tvSkinGrid .tv-skin-card").count() == 7
        m.screenshot(path=str(shots / "skin_drawer_m.png"))
        m.locator('#tvSkinGrid [data-skin="1"]').tap()
        time.sleep(0.35)
        assert m.locator("html").get_attribute("data-tv-skin") == "1"
        before = m.locator("#nowTitle").inner_text()
        m.tap('#mobileDock [data-dock="next"]')
        time.sleep(0.15)
        assert m.locator("#nowTitle").inner_text() != before
        assert not merrs, merrs
        assert not mlocal, mlocal
        mctx.close()
        browser.close()
    srv.shutdown()
    print("OK: 7 skins desktop 1440x900/1366x768 + mobile 390x844")


if __name__ == "__main__":
    main()
