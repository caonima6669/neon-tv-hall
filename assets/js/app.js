/* =========================================================
   霓虹电视厅 — app
   纯静态页面：咪咕官方直播页 iframe + 官方地方台 iframe，无 Worker / 代理。
   ========================================================= */
(function () {
  'use strict';

  const C = window.NEON_TV;
  if (!C) return;

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isMobile = () => window.matchMedia('(max-width: 900px)').matches;

  const GROUPS = [
    { id: 'cctv', name: '央视', icon: '#i-tv' },
    { id: 'sat', name: '卫视', icon: '#i-sat' },
    { id: 'local', name: '地方', icon: '#i-building' },
    { id: 'local_official', name: '地方官网', icon: '#i-globe' },
  ];
  const GROUP_MAP = Object.fromEntries(GROUPS.map((g) => [g.id, g]));
  const GROUP_IDS = GROUPS.map((g) => g.id);
  const DRAWER_GROUPS = GROUPS.concat([{ id: 'favorites', name: '收藏', icon: '#i-heart' }]);
  const DEFAULT_CHANNEL_ID = 'migu:608807420';
  const HOT_IDS = [
    'migu:608807420', // CCTV-1 综合
    'migu:631780532', // CCTV-2 财经
    'migu:641886683', // CCTV-5 体育
    'migu:624878396', // CCTV-6 电影
    'migu:651632648', // 东方卫视
    'local:zhejiang-sat', // 浙江卫视（官方官网）
  ];

  function hashHue(text) {
    let h = 0;
    for (let i = 0; i < text.length; i++) h = ((h << 5) - h + text.charCodeAt(i)) | 0;
    return Math.abs(h) % 360;
  }

  function detectLogoClass(name) {
    if (/东方卫视/.test(name)) return 'is-oriental';
    if (/浙江卫视/.test(name)) return 'is-zhejiang';
    if (/湖南卫视/.test(name)) return 'is-hunan';
    return '';
  }

  function parseMiguName(raw) {
    let m = String(raw).match(/^CCTV(\d+\+?)(.*)$/i);
    if (m) {
      const num = m[1];
      const sub = m[2] || '';
      return {
        name: 'CCTV-' + num + (sub ? ' ' + sub : ''),
        short: 'CCTV-' + num,
        sub,
        logo: 'cctv',
        num,
      };
    }
    m = String(raw).match(/^CGTN(.*)$/i);
    if (m) {
      const sub = m[1] || '';
      return {
        name: 'CGTN' + (sub ? ' ' + sub : ''),
        short: 'CGTN',
        sub,
        logo: 'cgtn',
        num: '',
      };
    }
    return { name: raw, short: raw, sub: '', logo: 'generic', num: '' };
  }

  // ---------- 频道数据 ----------
  const channels = [];
  const channelMap = new Map();

  C.MIGU_LIVE.groups.forEach((group) => {
    (group.channels || []).forEach(([pid, raw]) => {
      const parsed = parseMiguName(raw);
      const ch = {
        id: 'migu:' + pid,
        type: 'migu',
        pid,
        rawName: raw,
        name: parsed.name,
        short: parsed.short,
        sub: parsed.sub,
        logo: parsed.logo,
        num: parsed.num,
        group: group.id,
        groupName: group.name,
        searchText: (parsed.name + ' ' + raw + ' ' + group.name).toLowerCase(),
        hue: hashHue(raw),
        logoClass: detectLogoClass(parsed.name),
        mark: parsed.name.slice(0, 1),
      };
      channels.push(ch);
    });
  });

  (C.LOCAL_LIVE.channels || []).forEach((src) => {
    const name = src.name || '';
    const logoClass = detectLogoClass(name);
    const ch = {
      id: 'local:' + src.id,
      type: 'local',
      source: src,
      rawName: name,
      name,
      short: name,
      sub: '',
      logo: 'generic',
      num: '',
      group: 'local_official',
      groupName: '地方官网',
      searchText: (name + ' 官方地方台 官网').toLowerCase(),
      hue: hashHue(name),
      logoClass,
      mark: name.slice(0, 1),
    };
    channels.push(ch);
  });

  channels.forEach((ch) => channelMap.set(ch.id, ch));

  const channelAvailable = (ch) => {
    if (!ch) return false;
    if (ch.type !== 'local') return true;
    return isMobile() ? !!(ch.source && ch.source.m) : !!(ch.source && ch.source.d);
  };
  const channelsForGroup = (groupId) => channels.filter((ch) => ch.group === groupId && channelAvailable(ch));
  const getChannel = (id) => channelMap.get(id);

  // ---------- 本地存储 ----------
  const saved = (() => {
    try {
      const raw = localStorage.getItem(C.stateKey);
      const obj = raw ? JSON.parse(raw) : null;
      return obj && typeof obj === 'object' ? obj : {};
    } catch (_) { return {}; }
  })();

  const state = {
    groupId: GROUP_MAP[saved.groupId] ? saved.groupId : 'cctv',
    channelId: channelMap.has(saved.channelId) ? saved.channelId : DEFAULT_CHANNEL_ID,
    favorites: Array.isArray(saved.favorites) ? saved.favorites.filter((id) => channelMap.has(id)) : [],
    lastByGroup: saved.lastByGroup && typeof saved.lastByGroup === 'object' ? saved.lastByGroup : {},
  };
  if (!channelMap.has(state.channelId) || !channelAvailable(channelMap.get(state.channelId))) {
    state.channelId = DEFAULT_CHANNEL_ID;
    state.groupId = 'cctv';
  }
  const curInit = channelMap.get(state.channelId);
  if (curInit) state.groupId = curInit.group;

  function persist() {
    try {
      localStorage.setItem(C.stateKey, JSON.stringify({
        groupId: state.groupId,
        channelId: state.channelId,
        favorites: state.favorites,
        lastByGroup: state.lastByGroup,
      }));
    } catch (_) {}
  }

  function getActiveChannel() {
    let ch = channelMap.get(state.channelId);
    if (!ch || !channelAvailable(ch)) {
      ch = channelsForGroup(state.groupId)[0] || channelMap.get(DEFAULT_CHANNEL_ID) || channels.find(channelAvailable);
      if (ch) {
        state.channelId = ch.id;
        state.groupId = ch.group;
      }
    }
    return ch;
  }

  // ---------- DOM ----------
  const els = {
    groupNav: $('#groupNav'),
    mobileTabs: $('#mobileTabs'),
    searchInput: $('#searchInput'),
    searchClear: $('#searchClear'),
    mobileSearch: $('#mobileSearch'),
    mobileSearchInput: $('#mobileSearchInput'),
    mobileSearchBtn: $('#mobileSearchBtn'),
    mobileSearchClose: $('#mobileSearchClose'),
    playerShell: $('#playerShell'),
    playerFrame: $('#playerFrame'),
    playerLoading: $('#playerLoading'),
    playerLoadingText: $('#playerLoadingText'),
    playerFacade: $('#playerFacade'),
    playNowBtn: $('#playNowBtn'),
    playerBug: $('#playerBug'),
    playerError: $('#playerError'),
    playerErrorText: $('#playerErrorText'),
    playerErrorRetry: $('#playerErrorRetry'),
    playerErrorOpen: $('#playerErrorOpen'),
    nowTitle: $('#nowTitle'),
    nowMeta: $('#nowMeta'),
    nowSource: $('#nowSource'),
    stageSource: $('#stageSource'),
    openSourceLink: $('#openSourceLink'),
    btnFull: $('#btnFull'),
    btnRefresh: $('#btnRefresh'),
    btnFav: $('#btnFav'),
    railTitle: $('#railTitle'),
    railCount: $('#railCount'),
    channelGrid: $('#channelGrid'),
    railMore: $('#railMore'),
    railMoreMobile: $('#railMoreMobile'),
    mobileDock: $('#mobileDock'),
    dockFav: $('#dockFav'),
    drawer: $('#drawer'),
    drawerBackdrop: $('#drawerBackdrop'),
    drawerClose: $('#drawerClose'),
    drawerTabs: $('#drawerTabs'),
    drawerGrid: $('#drawerGrid'),
    toast: $('#toast'),
    favBadge: $('#favBadge'),
    favTopBtn: $('#favTopBtn'),
    aboutBtn: $('#aboutBtn'),
    noticeBtn: $('#noticeBtn'),
  };

  const ui = {
    query: '',
    activated: false,
    loading: false,
    loadSeq: 0,
    loadTimer: 0,
    drawerGroup: state.groupId,
    drawerOpen: false,
    drawerCloseTimer: 0,
    toastTimer: 0,
    lastMobile: isMobile(),
  };

  // ---------- 文本 & URL ----------
  const miguUrl = (pid) => C.MIGU_LIVE.base + encodeURIComponent(pid) + C.MIGU_LIVE.query;
  const localIsMobile = () => isMobile();
  const localUrl = (ch) => (localIsMobile() && ch.source.mobileUrl ? ch.source.mobileUrl : ch.source.url);
  const localCrop = (ch) => (localIsMobile() && ch.source.m ? ch.source.m : ch.source.d);

  function sourceUrl(ch) {
    if (!ch) return '#';
    return ch.type === 'local' ? localUrl(ch) : miguUrl(ch.pid);
  }

  function cardSub(ch) {
    if (ch.logo === 'cctv' || ch.logo === 'cgtn') return ch.sub || '频道';
    if (ch.group === 'sat') return '卫视';
    if (ch.group === 'local') return '地方';
    if (ch.group === 'local_official') return '地方官网';
    return ch.groupName || '';
  }

  function logoHtml(ch) {
    if (ch.logo === 'cctv') {
      return `<span class="cctv-logo"><span class="cctv-word"><b>C</b>CTV</span><span class="cctv-num">${esc(ch.num)}</span></span>`;
    }
    if (ch.logo === 'cgtn') {
      return `<span class="cctv-logo is-cgtn"><span class="cctv-word"><b>C</b>GTN</span></span>`;
    }
    return `<span class="gen-logo${ch.logoClass ? ' ' + ch.logoClass : ''}"><span class="gen-mark" style="--h:${ch.hue}"><span>${esc(ch.mark)}</span></span><span class="gen-word">${esc(ch.short)}</span></span>`;
  }

  function bugHtml(ch) {
    if (ch.logo === 'cctv') {
      return `<span class="cctv-logo"><span class="cctv-word"><b>C</b>CTV</span><span class="cctv-num">${esc(ch.num)}</span></span><span class="bug-sub">${esc(ch.sub || '直播')}</span>`;
    }
    if (ch.logo === 'cgtn') {
      return `<span class="cctv-logo is-cgtn"><span class="cctv-word"><b>C</b>GTN</span></span>${ch.sub ? `<span class="bug-sub">${esc(ch.sub)}</span>` : ''}`;
    }
    return `<span class="gen-logo${ch.logoClass ? ' ' + ch.logoClass : ''}"><span class="gen-mark" style="--h:${ch.hue}"><span>${esc(ch.mark)}</span></span><span class="gen-word">${esc(ch.name)}</span></span>`;
  }

  // ---------- 提示 ----------
  function toast(message) {
    if (!els.toast) return;
    clearTimeout(ui.toastTimer);
    els.toast.textContent = message;
    els.toast.classList.add('is-on');
    ui.toastTimer = setTimeout(() => els.toast.classList.remove('is-on'), 1900);
  }

  // ---------- 侧栏 / 手机 Tab ----------
  function renderNav() {
    els.groupNav.innerHTML = GROUPS.map((g) => `
      <button class="side-btn${state.groupId === g.id ? ' is-on' : ''}" type="button" data-group="${g.id}" aria-pressed="${state.groupId === g.id}">
        <svg class="ic"><use href="${g.icon}"></use></svg><span>${esc(g.name)}</span>
      </button>`).join('');
  }

  function renderMobileTabs() {
    els.mobileTabs.innerHTML = GROUPS.map((g) => `
      <button class="m-tab${state.groupId === g.id ? ' is-on' : ''}" type="button" role="tab" aria-selected="${state.groupId === g.id}" data-group="${g.id}">${esc(g.name)}</button>`).join('');
  }

  // ---------- 播放器 ----------
  function clearPlayerError() {
    els.playerError.hidden = true;
  }

  function showPlayerError(text) {
    const ch = getActiveChannel();
    if (!ch) return;
    els.playerErrorText.textContent = text || '可以刷新重试，或打开官方原页观看。';
    els.playerErrorOpen.href = sourceUrl(ch);
    els.playerError.hidden = false;
  }

  function resetFrameForFacade() {
    clearTimeout(ui.loadTimer);
    ui.loading = false;
    els.playerShell.dataset.state = 'idle';
    els.playerShell.classList.remove('is-loading', 'is-local');
    els.playerLoading.hidden = true;
    els.playerFrame.hidden = true;
    try { els.playerFrame.src = 'about:blank'; } catch (_) {}
    els.playerFrame.style.width = '';
    els.playerFrame.style.height = '';
    els.playerFrame.style.transform = '';
    clearPlayerError();
  }

  function applyLocalCrop(ch) {
    if (!ch || ch.type !== 'local') return;
    const crop = localCrop(ch);
    if (!crop) return;
    const width = els.playerShell.clientWidth;
    if (!width) return;
    const scale = width / crop.w;
    const vw = localIsMobile() && ch.source.mvw ? ch.source.mvw : ch.source.vw;
    const vh = localIsMobile() && ch.source.mvh ? ch.source.mvh : ch.source.vh;
    els.playerFrame.style.width = vw + 'px';
    els.playerFrame.style.height = vh + 'px';
    els.playerFrame.style.transform = `scale(${scale}) translate(${-crop.x}px, ${-crop.y}px)`;
  }

  function isInsecureSource(ch) {
    return location.protocol === 'https:' && /^http:\/\//i.test(sourceUrl(ch));
  }

  function loadCurrentPlayer(opts) {
    const ch = getActiveChannel();
    if (!ch) return;
    const seq = ++ui.loadSeq;
    ui.activated = true;
    clearTimeout(ui.loadTimer);

    // HTTPS 站点无法内嵌 http:// 的官网直播，先用明确提示兜底，避免一直转圈。
    if (isInsecureSource(ch)) {
      ui.loading = false;
      els.playerShell.dataset.state = 'error';
      els.playerShell.classList.remove('is-loading');
      els.playerLoading.hidden = true;
      els.playerFrame.hidden = true;
      try { els.playerFrame.src = 'about:blank'; } catch (_) {}
      showPlayerError('该频道官网仅支持 HTTP 访问，浏览器会拦截 HTTPS 页面内嵌；请点「原页」在新窗口打开。');
      return;
    }

    ui.loading = true;
    clearPlayerError();

    els.playerShell.dataset.state = 'loading';
    els.playerShell.classList.add('is-loading');
    els.playerShell.classList.toggle('is-local', ch.type === 'local');
    els.playerFrame.hidden = false;
    els.playerLoading.hidden = false;
    els.playerLoadingText.textContent = ch.type === 'local' ? `正在打开 ${ch.name} 官方直播…` : `正在连接 ${ch.name} 直播画面…`;

    if (ch.type === 'migu') {
      els.playerFrame.style.width = '100%';
      els.playerFrame.style.height = '100%';
      els.playerFrame.style.transform = 'none';
      els.playerFrame.title = `咪咕视频 ${ch.name} 直播`;
      els.playerFrame.src = miguUrl(ch.pid);
    } else {
      applyLocalCrop(ch);
      els.playerFrame.title = `官方地方台 ${ch.name} 直播`;
      els.playerFrame.src = localUrl(ch);
    }

    // 部分官网可能禁止 iframe 或响应很慢，超时后收起加载并给出提示
    ui.loadTimer = setTimeout(() => {
      if (seq !== ui.loadSeq || !ui.loading) return;
      ui.loading = false;
      els.playerLoading.hidden = true;
      els.playerShell.dataset.state = 'live';
      els.playerShell.classList.remove('is-loading');
      showPlayerError('直播源响应较慢，可能被官网限制嵌入；可以刷新重试或打开原页。');
    }, 12000);
  }

  function selectChannel(id, opts) {
    const options = opts || {};
    const ch = getChannel(id);
    if (!ch) return;
    if (!channelAvailable(ch)) return;
    state.channelId = ch.id;
    state.groupId = ch.group;
    state.lastByGroup[ch.group] = ch.id;
    if (options.clearQuery) {
      ui.query = '';
      syncSearchInputs('');
    }
    persist();
    updateAllUI();
    if (ui.activated) loadCurrentPlayer();
    else resetFrameForFacade();
    if (!isMobile()) {
      const activeCard = els.channelGrid.querySelector('.channel-card.is-on');
      if (activeCard) activeCard.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  function selectGroup(groupId) {
    if (!GROUP_MAP[groupId]) return;
    const list = channelsForGroup(groupId);
    if (!list.length) return;
    let target = state.lastByGroup[groupId] ? getChannel(state.lastByGroup[groupId]) : null;
    if (!target || target.group !== groupId || !channelAvailable(target)) target = list[0];
    ui.query = '';
    syncSearchInputs('');
    if (state.channelId === target.id && state.groupId === groupId) {
      renderRail();
      return;
    }
    selectChannel(target.id, { clearQuery: true });
  }

  function goRelative(delta) {
    const list = channelsForGroup(state.groupId);
    if (!list.length) return;
    let idx = list.findIndex((ch) => ch.id === state.channelId);
    if (idx < 0) idx = 0;
    const next = list[(idx + delta + list.length) % list.length];
    if (next) selectChannel(next.id);
  }

  function reloadCurrent() {
    if (!ui.activated) {
      loadCurrentPlayer();
      return;
    }
    loadCurrentPlayer();
    if (els.btnRefresh) {
      els.btnRefresh.classList.add('is-busy');
      setTimeout(() => els.btnRefresh.classList.remove('is-busy'), 700);
    }
  }

  function toggleFullscreen() {
    if (!ui.activated) loadCurrentPlayer();
    const shell = els.playerShell;
    if (document.fullscreenElement) {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
      return;
    }
    if (shell.requestFullscreen) {
      shell.requestFullscreen().catch(() => {
        toast('当前浏览器不支持页面全屏，可点「原页」观看');
      });
    } else {
      toast('当前浏览器不支持页面全屏，可点「原页」观看');
    }
  }

  function syncFullscreenUI() {
    const on = document.fullscreenElement === els.playerShell;
    if (els.btnFull) {
      const label = els.btnFull.querySelector('span');
      if (label) label.textContent = on ? '退出' : '全屏';
      els.btnFull.classList.toggle('is-on', on);
    }
    const dockFull = els.mobileDock && els.mobileDock.querySelector('[data-dock="full"] span');
    if (dockFull) dockFull.textContent = on ? '退出' : '全屏';
    if (on && getActiveChannel() && getActiveChannel().type === 'local') {
      requestAnimationFrame(() => applyLocalCrop(getActiveChannel()));
    }
  }

  // ---------- 收藏 ----------
  const isFav = (id) => state.favorites.includes(id);

  function syncFavUI() {
    const ch = getActiveChannel();
    const on = !!ch && isFav(ch.id);
    if (els.btnFav) {
      els.btnFav.classList.toggle('is-on', on);
      const label = els.btnFav.querySelector('span');
      if (label) label.textContent = on ? '已收藏' : '收藏';
      els.btnFav.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    if (els.dockFav) {
      els.dockFav.classList.toggle('is-on', on);
      const label = els.dockFav.querySelector('span');
      if (label) label.textContent = on ? '已收藏' : '收藏';
      els.dockFav.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    if (els.favBadge) {
      const n = state.favorites.length;
      els.favBadge.hidden = n === 0;
      els.favBadge.textContent = n > 99 ? '99+' : String(n);
    }
  }

  function toggleFavorite() {
    const ch = getActiveChannel();
    if (!ch) return;
    const idx = state.favorites.indexOf(ch.id);
    if (idx >= 0) {
      state.favorites.splice(idx, 1);
      toast('已取消收藏 ' + ch.name);
    } else {
      state.favorites.push(ch.id);
      toast('已收藏 ' + ch.name);
    }
    persist();
    syncFavUI();
    renderRail();
    if (ui.drawerOpen && ui.drawerGroup === 'favorites') renderDrawerGrid();
  }

  // ---------- 当前频道信息 ----------
  function renderStageInfo() {
    const ch = getActiveChannel();
    if (!ch) return;
    els.nowTitle.textContent = ch.name;
    els.nowMeta.textContent = ch.type === 'local' ? '官方地方台 · 官网直播' : '正在直播 · 高清流畅';
    els.nowSource.textContent = ch.type === 'local' ? '官方页面' : '咪咕视频';
    els.stageSource.textContent = ch.type === 'local' ? '官方地方台' : '咪咕直播';
    els.playerBug.innerHTML = bugHtml(ch);
    const url = sourceUrl(ch);
    els.openSourceLink.href = url;
    els.openSourceLink.title = '打开 ' + ch.name + ' 官方原页';
    els.playerErrorOpen.href = url;
    els.playerFrame.title = (ch.type === 'local' ? '官方地方台 ' : '咪咕视频 ') + ch.name + ' 直播';
    document.title = ch.name + ' · 霓虹电视厅';
    syncFavUI();
  }

  // ---------- 频道墙 ----------
  function channelCardHtml(ch) {
    const on = ch.id === state.channelId;
    const fav = isFav(ch.id);
    return `<button class="channel-card${on ? ' is-on' : ''}" type="button" data-channel="${esc(ch.id)}" aria-pressed="${on}" title="${esc(ch.name)}">
      ${fav ? '<span class="card-badge" aria-label="已收藏"></span>' : ''}
      <span class="card-logo">${logoHtml(ch)}</span>
      <span class="card-sub">${esc(cardSub(ch))}</span>
    </button>`;
  }

  function searchChannels(query) {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const parts = q.split(/\s+/).filter(Boolean);
    return channels
      .filter(channelAvailable)
      .map((ch) => ({ ch, text: ch.searchText }))
      .filter((x) => parts.every((p) => x.text.includes(p)))
      .sort((a, b) => {
        const an = a.ch.name.toLowerCase();
        const bn = b.ch.name.toLowerCase();
        const as = an.startsWith(q) ? 0 : an.includes(q) ? 1 : 2;
        const bs = bn.startsWith(q) ? 0 : bn.includes(q) ? 1 : 2;
        return as - bs || a.ch.name.localeCompare(b.ch.name, 'zh-CN');
      })
      .map((x) => x.ch);
  }

  function renderRail() {
    const q = ui.query.trim();
    let list = [];
    let title = '热门频道';

    if (q) {
      list = searchChannels(q);
      title = '搜索结果';
    } else if (state.groupId === 'cctv') {
      list = HOT_IDS.map(getChannel).filter((ch) => ch && channelAvailable(ch));
      title = '热门频道';
    } else {
      list = channelsForGroup(state.groupId);
      title = GROUP_MAP[state.groupId].name + '频道';
    }

    els.railTitle.textContent = title;
    els.railCount.textContent = q ? `${list.length} 个频道` : (state.groupId === 'cctv' && !q ? '推荐' : `${list.length} 个`);
    els.channelGrid.innerHTML = list.length
      ? list.map((ch) => channelCardHtml(ch)).join('')
      : `<div class="rail-empty">${q ? '没有找到匹配的频道，换个关键词试试' : '暂无可播放的频道'}</div>`;
  }

  function renderDock() {
    syncFavUI();
  }

  function updateAllUI() {
    renderNav();
    renderMobileTabs();
    renderStageInfo();
    renderRail();
    renderDock();
    if (ui.drawerOpen) {
      renderDrawerTabs();
      renderDrawerGrid();
    }
  }

  // ---------- 搜索 ----------
  function syncSearchInputs(value) {
    const v = value == null ? ui.query : value;
    if (els.searchInput) els.searchInput.value = v;
    if (els.mobileSearchInput) els.mobileSearchInput.value = v;
    if (els.searchClear) els.searchClear.hidden = !v;
  }

  function setQuery(value) {
    ui.query = String(value == null ? '' : value);
    syncSearchInputs(ui.query);
    renderRail();
  }

  function closeMobileSearch() {
    els.mobileSearch.classList.remove('is-open');
    els.mobileSearchInput.blur();
  }

  // ---------- 全部频道抽屉 ----------
  function renderDrawerTabs() {
    els.drawerTabs.innerHTML = DRAWER_GROUPS.map((g) => {
      let count = 0;
      if (g.id === 'favorites') count = state.favorites.length;
      else count = channelsForGroup(g.id).length;
      return `<button class="drawer-tab${ui.drawerGroup === g.id ? ' is-on' : ''}" type="button" role="tab" aria-selected="${ui.drawerGroup === g.id}" data-drawer-group="${g.id}">${esc(g.name)} <span class="drawer-tab-n">${count}</span></button>`;
    }).join('');
  }

  function renderDrawerGrid() {
    let list;
    if (ui.drawerGroup === 'favorites') {
      list = state.favorites.map(getChannel).filter((ch) => ch && channelAvailable(ch));
    } else {
      list = channelsForGroup(ui.drawerGroup);
    }
    els.drawerGrid.innerHTML = list.length
      ? list.map((ch) => channelCardHtml(ch)).join('')
      : `<div class="drawer-empty">${ui.drawerGroup === 'favorites' ? '还没有收藏频道，点播放器下方的爱心即可收藏。' : '这个分组暂时没有可用频道。'}</div>`;
  }

  function openDrawer(groupId) {
    clearTimeout(ui.drawerCloseTimer);
    ui.drawerOpen = true;
    ui.drawerGroup = groupId || state.groupId;
    if (!DRAWER_GROUPS.some((g) => g.id === ui.drawerGroup)) ui.drawerGroup = state.groupId;
    renderDrawerTabs();
    renderDrawerGrid();
    els.drawerBackdrop.hidden = false;
    els.drawer.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => els.drawer.classList.add('is-open'));
  }

  function closeDrawer() {
    if (!ui.drawerOpen) return;
    ui.drawerOpen = false;
    els.drawer.classList.remove('is-open');
    els.drawer.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    clearTimeout(ui.drawerCloseTimer);
    ui.drawerCloseTimer = setTimeout(() => {
      if (!ui.drawerOpen) els.drawerBackdrop.hidden = true;
    }, 280);
  }

  // ---------- 视口切换 ----------
  function handleViewportModeChange() {
    const ch = getActiveChannel();
    if (ch && !channelAvailable(ch)) {
      const fallback = channelsForGroup(ch.group)[0] || getChannel(DEFAULT_CHANNEL_ID);
      if (fallback) {
        state.channelId = fallback.id;
        state.groupId = fallback.group;
        persist();
      }
    }
    updateAllUI();
    const now = getActiveChannel();
    if (now) {
      if (ui.activated) loadCurrentPlayer();
      else resetFrameForFacade();
    }
  }

  // ---------- 事件绑定 ----------
  function bindEvents() {
    els.groupNav.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-group]');
      if (btn) selectGroup(btn.dataset.group);
    });
    els.mobileTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-group]');
      if (btn) selectGroup(btn.dataset.group);
    });

    els.channelGrid.addEventListener('click', (e) => {
      const card = e.target.closest('[data-channel]');
      if (card) selectChannel(card.dataset.channel, { clearQuery: true });
    });
    els.drawerGrid.addEventListener('click', (e) => {
      const card = e.target.closest('[data-channel]');
      if (card) {
        selectChannel(card.dataset.channel, { clearQuery: true });
        closeDrawer();
      }
    });
    els.drawerTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-drawer-group]');
      if (!tab) return;
      ui.drawerGroup = tab.dataset.drawerGroup;
      renderDrawerTabs();
      renderDrawerGrid();
    });

    els.playNowBtn.addEventListener('click', (e) => { e.stopPropagation(); loadCurrentPlayer(); });
    els.playerFacade.addEventListener('click', () => loadCurrentPlayer());
    els.playerErrorRetry.addEventListener('click', () => loadCurrentPlayer());
    els.btnRefresh.addEventListener('click', reloadCurrent);
    els.btnFull.addEventListener('click', toggleFullscreen);
    els.btnFav.addEventListener('click', toggleFavorite);

    els.mobileDock.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-dock]');
      if (!btn) return;
      const action = btn.dataset.dock;
      if (action === 'prev') goRelative(-1);
      else if (action === 'next') goRelative(1);
      else if (action === 'full') toggleFullscreen();
      else if (action === 'refresh') reloadCurrent();
      else if (action === 'fav') toggleFavorite();
    });

    els.playerFrame.addEventListener('load', () => {
      if (!ui.loading) return;
      if (!els.playerFrame.src || els.playerFrame.src === 'about:blank') return;
      clearTimeout(ui.loadTimer);
      ui.loading = false;
      els.playerLoading.hidden = true;
      els.playerShell.dataset.state = 'live';
      els.playerShell.classList.remove('is-loading');
    });

    els.searchInput.addEventListener('input', (e) => setQuery(e.target.value));
    els.searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { setQuery(''); els.searchInput.blur(); }
    });
    els.searchClear.addEventListener('click', () => {
      setQuery('');
      els.searchInput.focus();
    });
    els.mobileSearchInput.addEventListener('input', (e) => setQuery(e.target.value));
    els.mobileSearchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { setQuery(''); closeMobileSearch(); }
    });
    els.mobileSearchBtn.addEventListener('click', () => {
      els.mobileSearch.classList.toggle('is-open');
      if (els.mobileSearch.classList.contains('is-open')) {
        setTimeout(() => els.mobileSearchInput.focus(), 30);
      } else {
        closeMobileSearch();
      }
    });
    els.mobileSearchClose.addEventListener('click', () => {
      setQuery('');
      closeMobileSearch();
    });

    els.railMore.addEventListener('click', () => openDrawer(state.groupId));
    els.railMoreMobile.addEventListener('click', () => openDrawer(state.groupId));
    els.drawerClose.addEventListener('click', closeDrawer);
    els.drawerBackdrop.addEventListener('click', closeDrawer);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && ui.drawerOpen) closeDrawer();
      if (e.key === 'f' || e.key === 'F') {
        const tag = (document.activeElement && document.activeElement.tagName) || '';
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') toggleFullscreen();
      }
    });

    els.favTopBtn.addEventListener('click', () => openDrawer('favorites'));
    els.aboutBtn.addEventListener('click', () => toast('霓虹电视厅 · 央视 / 卫视 / 地方台 / 官方地方台，纯静态直连'));
    els.noticeBtn.addEventListener('click', () => toast('直播通知：高清频道已就绪，点播放器即可开播'));

    document.addEventListener('fullscreenchange', syncFullscreenUI);

    window.addEventListener('resize', () => {
      const mobile = isMobile();
      if (mobile !== ui.lastMobile) {
        ui.lastMobile = mobile;
        handleViewportModeChange();
      } else {
        const ch = getActiveChannel();
        if (ui.activated && ch && ch.type === 'local') applyLocalCrop(ch);
      }
    });
  }

  // ---------- 启动 ----------
  function boot() {
    if (!C.MIGU_LIVE || !C.MIGU_LIVE.groups || !C.LOCAL_LIVE) {
      console.error('NEON_TV config missing');
      return;
    }
    bindEvents();
    updateAllUI();
    resetFrameForFacade();
  }

  boot();
})();