/* =========================================================
   霓虹电视厅 — 换肤（原版 + 6 款新皮肤）
   纯前端 localStorage / URL 参数切换，不发任何请求。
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
  const KEY = 'neon_tv_skin';
  const root = document.documentElement;
  const btn = document.getElementById('tvSkinBtn');
  const drawer = document.getElementById('tvSkinDrawer');
  const grid = document.getElementById('tvSkinGrid');
  const closeBtn = document.getElementById('tvSkinClose');
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (!btn || !drawer || !grid) return;

  const has = (id) => THEMES.some((t) => t.id === String(id));
  const cfgOf = (id) => THEMES.find((t) => t.id === String(id)) || THEMES[0];
  const ordinal = (id) => THEMES.findIndex((t) => t.id === String(id));

  function setDrawer(open) {
    drawer.classList.toggle('is-open', open);
    drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
    document.body.classList.toggle('skin-drawer-open', open);
  }

  function applySkin(id, save) {
    const tid = has(id) ? String(id) : '0';
    const cfg = cfgOf(tid);
    THEMES.forEach((t) => root.classList.remove('tv-skin-' + t.id));
    root.classList.add('tv-skin-' + tid);
    root.setAttribute('data-tv-skin', tid);
    if (document.body) document.body.setAttribute('data-tv-skin', tid);
    if (metaTheme) metaTheme.setAttribute('content', cfg.color);
    grid.querySelectorAll('.tv-skin-card').forEach((c) => {
      c.classList.toggle('is-on', c.getAttribute('data-skin') === tid);
    });
    const idx = ordinal(tid);
    btn.title = '当前皮肤：' + (idx === 0 ? '原版' : idx + ' · ' + cfg.name) + '（点击换肤）';
    if (save) {
      try {
        localStorage.setItem(KEY, tid);
        // 手动换肤后去掉地址栏里的 ?skin=，避免刷新时旧直达参数覆盖刚选的皮肤
        if (/[?&]skin=/.test(location.search)) {
          const u = new URL(location.href);
          u.searchParams.delete('skin');
          history.replaceState(null, '', u.pathname + u.search + u.hash);
        }
      } catch (err) {}
    }
  }

  grid.innerHTML = THEMES.map((t, i) => (
    '<button type="button" class="tv-skin-card" data-skin="' + t.id + '" aria-label="' + t.name + '">' +
      '<span class="tv-skin-thumb" style="background-image:url(assets/skins/preview-' + t.id + '.jpg)"></span>' +
      '<span class="tv-skin-name"><b>' + (i === 0 ? '原' : i) + '</b>' + t.name + '</span>' +
    '</button>'
  )).join('');

  grid.addEventListener('click', (e) => {
    const card = e.target && e.target.closest ? e.target.closest('.tv-skin-card') : null;
    if (!card) return;
    const id = card.getAttribute('data-skin');
    applySkin(id, true);
    setDrawer(false);
    showToast('已切换皮肤：' + (ordinal(id) === 0 ? '霓虹原版' : ordinal(id) + ' · ' + cfgOf(id).name));
  });

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(window.__tvSkinToast);
    window.__tvSkinToast = setTimeout(() => el.classList.remove('is-on'), 1700);
  }

  btn.addEventListener('click', () => {
    setDrawer(!drawer.classList.contains('is-open'));
  });
  if (closeBtn) closeBtn.addEventListener('click', () => setDrawer(false));
  drawer.addEventListener('click', (e) => { if (e.target === drawer) setDrawer(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawer.classList.contains('is-open')) setDrawer(false);
  });

  // 初始：URL ?skin=N 优先，其次本地记住，默认原版 0
  let initId = '0';
  try {
    const m = /[?&]skin=([0-9]+)/.exec(location.search);
    if (m && has(m[1])) initId = m[1];
    else {
      const saved = localStorage.getItem(KEY);
      if (saved && has(saved)) initId = saved;
    }
  } catch (err) {}
  applySkin(initId, false);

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
