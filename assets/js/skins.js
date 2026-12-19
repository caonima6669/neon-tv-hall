/* =========================================================
   霓虹电视厅 — 换肤（原版 + 6 款新皮肤）
   纯前端 localStorage / URL 参数切换；每日自动轮换，不发任何请求。
   ========================================================= */
(function () {
  'use strict';
  const THEMES = [
    { id: '0', name: '霓虹原版', color: '#05090f' },
    { id: '1', name: '午夜胶片', color: '#140f0c' },
    { id: '2', name: '晨雾玻璃', color: '#e5ebf5' },
    { id: '3', name: '纸感编辑部', color: '#f3efe6' },
    { id: '4', name: '未来白', color: '#e7e9ed' },
    { id: '5', name: '泳池日落', color: '#0b3b44' },
    { id: '6', name: '画廊赤陶', color: '#1d1512' }
  ];
  // 每日自动轮换只在 6 款新皮肤之间循环；原版保留为手动选择。
  const AUTO_THEMES = THEMES.slice(1);
  const KEY = 'neon_tv_skin';
  const MANUAL_KEY = 'neon_tv_skin_manual';
  const DAY_MS = 86400000;
  // 以 2026-12-19 为第 1 款（午夜胶片），本地日历日 0 点顺延下一款。
  const ROTATE_ANCHOR = Date.UTC(2026, 11, 19) / DAY_MS;

  const root = document.documentElement;
  const btn = document.getElementById('tvSkinBtn');
  const drawer = document.getElementById('tvSkinDrawer');
  const grid = document.getElementById('tvSkinGrid');
  const closeBtn = document.getElementById('tvSkinClose');
  const autoBtn = document.getElementById('tvSkinAuto');
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (!btn || !drawer || !grid) return;

  const has = (id) => THEMES.some((t) => t.id === String(id));
  const cfgOf = (id) => THEMES.find((t) => t.id === String(id)) || THEMES[0];
  const ordinal = (id) => THEMES.findIndex((t) => t.id === String(id));
  const labelOf = (id) => ordinal(id) === 0 ? '霓虹原版' : ordinal(id) + ' · ' + cfgOf(id).name;

  function dayKey(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function autoSkinId(d) {
    const n = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
    const idx = ((n - ROTATE_ANCHOR) % AUTO_THEMES.length + AUTO_THEMES.length) % AUTO_THEMES.length;
    return AUTO_THEMES[idx].id;
  }

  function readManualToday() {
    try {
      const raw = localStorage.getItem(MANUAL_KEY);
      if (!raw) return '';
      const o = JSON.parse(raw);
      if (o && o.id && has(o.id) && o.day === dayKey(new Date())) return String(o.id);
    } catch (err) {}
    return '';
  }

  function saveManual(id) {
    try {
      localStorage.setItem(MANUAL_KEY, JSON.stringify({ id: String(id), day: dayKey(new Date()) }));
      localStorage.setItem(KEY, String(id));
    } catch (err) {}
  }

  function clearManual() {
    try {
      localStorage.removeItem(MANUAL_KEY);
      localStorage.removeItem(KEY);
    } catch (err) {}
  }

  function migrateLegacyManual() {
    try {
      const legacy = localStorage.getItem(KEY);
      if (legacy && has(legacy) && !readManualToday()) {
        localStorage.setItem(MANUAL_KEY, JSON.stringify({ id: String(legacy), day: dayKey(new Date()) }));
      }
    } catch (err) {}
  }

  function stripSkinParam() {
    try {
      const u = new URL(location.href);
      if (u.searchParams.has('skin')) {
        u.searchParams.delete('skin');
        history.replaceState(null, '', u.pathname + u.search + u.hash);
      }
    } catch (err) {}
  }

  function setDrawer(open) {
    drawer.classList.toggle('is-open', open);
    drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
    document.body.classList.toggle('skin-drawer-open', open);
  }

  function applySkin(id, manual) {
    const tid = has(id) ? String(id) : '0';
    const cfg = cfgOf(tid);
    THEMES.forEach((t) => root.classList.remove('tv-skin-' + t.id));
    root.classList.add('tv-skin-' + tid);
    root.setAttribute('data-tv-skin', tid);
    root.setAttribute('data-tv-skin-mode', manual ? 'manual' : 'auto');
    if (document.body) document.body.setAttribute('data-tv-skin', tid);
    if (metaTheme) metaTheme.setAttribute('content', cfg.color);
    grid.querySelectorAll('.tv-skin-card').forEach((c) => {
      c.classList.toggle('is-on', c.getAttribute('data-skin') === tid);
    });
    btn.title = (manual ? '今日手动皮肤：' : '今日自动皮肤：') + labelOf(tid) + '（点击换肤）';
  }

  grid.innerHTML = THEMES.map((t, i) => (
    '<button type="button" class="tv-skin-card" data-skin="' + t.id + '" aria-label="' + t.name + '">' +
      '<span class="tv-skin-thumb" style="background-image:url(assets/skins/preview-' + t.id + '.jpg)"></span>' +
      '<span class="tv-skin-name"><b>' + (i === 0 ? '原' : i) + '</b>' + t.name + '</span>' +
    '</button>'
  )).join('');

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(window.__tvSkinToast);
    window.__tvSkinToast = setTimeout(() => el.classList.remove('is-on'), 1700);
  }

  grid.addEventListener('click', (e) => {
    const card = e.target && e.target.closest ? e.target.closest('.tv-skin-card') : null;
    if (!card) return;
    const id = card.getAttribute('data-skin');
    saveManual(id);
    stripSkinParam();
    applySkin(id, true);
    setDrawer(false);
    showToast('已切换：' + labelOf(id) + '（今天固定，明天自动轮换）');
  });

  if (autoBtn) {
    autoBtn.addEventListener('click', () => {
      clearManual();
      stripSkinParam();
      const id = autoSkinId(new Date());
      applySkin(id, false);
      setDrawer(false);
      showToast('已跟随每日自动：今日 ' + labelOf(id));
    });
  }

  btn.addEventListener('click', () => {
    setDrawer(!drawer.classList.contains('is-open'));
  });
  if (closeBtn) closeBtn.addEventListener('click', () => setDrawer(false));
  drawer.addEventListener('click', (e) => { if (e.target === drawer) setDrawer(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawer.classList.contains('is-open')) setDrawer(false);
  });

  // 初始优先级：URL ?skin=N 直达 > 今日手动选择 > 每日自动皮肤
  let initId = '', initManual = false;
  try {
    const m = /[?&]skin=([0-9]+)/.exec(location.search);
    if (m && has(m[1])) initId = m[1];
    if (!initId) {
      const saved = readManualToday();
      if (saved) { initId = saved; initManual = true; }
    }
    if (!initId) {
      migrateLegacyManual();
      const savedLegacy = readManualToday();
      if (savedLegacy) { initId = savedLegacy; initManual = true; }
    }
    if (!initId) initId = autoSkinId(new Date());
  } catch (err) {
    initId = autoSkinId(new Date());
  }
  applySkin(initId, initManual);

  // 页面跨 0 点仍开着时，自动切到新一天的皮肤；当天手动选择仍优先。
  function scheduleMidnight() {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1, 0);
    const wait = Math.max(1000, next.getTime() - now.getTime());
    setTimeout(() => {
      try {
        const m2 = /[?&]skin=([0-9]+)/.exec(location.search);
        if (m2 && has(m2[1])) {
          applySkin(m2[1], false);
        } else {
          const manualToday = readManualToday();
          if (manualToday) applySkin(manualToday, true);
          else applySkin(autoSkinId(new Date()), false);
        }
      } catch (err) {}
      scheduleMidnight();
    }, wait);
  }
  scheduleMidnight();

  // 未来白皮肤的大号台号水印：跟随当前频道号（CCTV-1 → 01）
  const stage = document.querySelector('.stage');
  const nowBar = document.querySelector('.now-bar');
  const nowTitle = document.getElementById('nowTitle');
  function syncChNum() {
    if (!stage) return;
    const text = nowTitle ? nowTitle.textContent : '';
    const m = /(?:CCTV-?|中央|频道)?\s*(\d{1,2})/i.exec(text);
    const num = m ? m[1] : '01';
    const pad = num.padStart(2, '0');
    stage.setAttribute('data-ch-num', pad);
    if (nowBar) nowBar.setAttribute('data-ch-num', pad);
  }
  if (nowTitle && window.MutationObserver) {
    new MutationObserver(syncChNum).observe(nowTitle, { childList: true, characterData: true, subtree: true });
  }
  syncChNum();
})();
