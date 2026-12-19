#!/usr/bin/env python3
"""霓虹电视厅本地冒烟：双端布局、搜索、收藏、抽屉、播放 iframe 地址检查。"""
import functools
import http.server
import os
import threading
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
PORT = 8141
CHROME = "/opt/vm/preinstall/ms-playwright/chromium-1169/chrome-linux/chrome"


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

        # 桌面 1440×900
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        pg = ctx.new_page()
        errors = []
        pg.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
        pg.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
        pg.route("**/*", stub_external)
        pg.goto(base, wait_until="networkidle")
        time.sleep(0.3)
        assert pg.locator("#nowTitle").inner_text() == "CCTV-1 综合"
        assert pg.locator("#channelGrid .channel-card").count() == 6
        assert pg.locator("#groupNav .side-btn").count() == 4
        pg.click('#groupNav [data-group="sat"]')
        time.sleep(0.15)
        assert pg.locator("#railCount").inner_text() == "22 个"
        assert pg.locator("#channelGrid .channel-card").count() == 22
        pg.fill("#searchInput", "CCTV5")
        time.sleep(0.15)
        assert pg.locator("#railTitle").inner_text() == "搜索结果"
        assert pg.locator("#railCount").inner_text() == "2 个频道"
        pg.locator("#channelGrid .channel-card").first.click()
        time.sleep(0.15)
        assert pg.locator("#nowTitle").inner_text() == "CCTV-5 体育"
        assert pg.input_value("#searchInput") == ""
        pg.click("#btnFav")
        time.sleep(0.1)
        assert pg.locator("#favBadge").inner_text() == "1"
        assert "is-on" in (pg.locator("#btnFav").get_attribute("class") or "")
        pg.click("#railMore")
        time.sleep(0.35)
        assert "is-open" in (pg.locator("#drawer").get_attribute("class") or "")
        assert pg.locator("#drawerTabs .drawer-tab").count() == 5
        pg.click("#drawerClose")
        time.sleep(0.35)
        pg.click('#groupNav [data-group="local_official"]')
        time.sleep(0.15)
        assert pg.locator("#channelGrid .channel-card").count() == 24
        pg.locator('#channelGrid [data-channel="local:qingdao-news"]').click()
        time.sleep(0.15)
        pg.click("#playNowBtn")
        time.sleep(0.35)
        assert pg.locator("#playerShell").get_attribute("data-state") == "live"
        assert pg.locator("#playerFrame").get_attribute("src").startswith("https://www.qtv.com.cn/")
        pg.click('#groupNav [data-group="cctv"]')
        time.sleep(0.15)
        pg.locator('#channelGrid [data-channel="migu:608807420"]').click()
        time.sleep(0.35)
        assert pg.locator("#playerFrame").get_attribute("src") == "https://m.miguvideo.com/m/liveDetail/608807420?channelId=10010001005"
        pg.screenshot(path=str(shots / "desktop_test.png"))
        assert not errors, errors
        ctx.close()

        # 手机 390×844
        mctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        m = mctx.new_page()
        merrors = []
        m.on("pageerror", lambda e: merrors.append(str(e)))
        m.route("**/*", stub_external)
        m.goto(base, wait_until="networkidle")
        time.sleep(0.3)
        assert m.locator("#channelGrid .channel-card").count() == 6
        assert m.locator("#mobileTabs .m-tab").count() == 4
        size = m.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
        assert size[0] == size[1], "mobile horizontal overflow"
        m.click('#mobileTabs [data-group="local_official"]')
        time.sleep(0.15)
        assert m.locator("#channelGrid .channel-card").count() == 19
        before = m.locator("#nowTitle").inner_text()
        m.click('#mobileDock [data-dock="next"]')
        time.sleep(0.15)
        assert m.locator("#nowTitle").inner_text() != before
        m.click("#mobileSearchBtn")
        time.sleep(0.15)
        assert "is-open" in (m.locator("#mobileSearch").get_attribute("class") or "")
        m.fill("#mobileSearchInput", "CCTV6")
        time.sleep(0.15)
        assert m.locator("#railCount").inner_text() == "1 个频道"
        m.click("#mobileSearchClose")
        time.sleep(0.15)
        m.click("#playNowBtn")
        time.sleep(0.35)
        assert m.locator("#playerShell").get_attribute("data-state") == "live"
        m.screenshot(path=str(shots / "mobile_test.png"))
        assert not merrors, merrors
        mctx.close()
        browser.close()
    srv.shutdown()
    print("OK: desktop 1440x900 + mobile 390x844")


if __name__ == "__main__":
    main()
