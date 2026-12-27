(() => {
  const $ = selector => document.querySelector(selector);
  const query = $('#query');
  const matches = $('#matches');
  const suggestions = $('#suggestions');
  const consent = $('#consent');
  let toggle;
  const engines = $('#engines');
  const preferences = $('#preferences');
  const addSite = $('#add-site');
  const topList = $('#top-list');
  const {options,save:saveOptions} = HomeSettings;
  let provider;
  const suggestUrls = {
    google: 'https://www.google.com/complete/search?client=firefox&q=',
    bing: 'https://www.bing.com/osjson.aspx?query=',
    baidu: 'https://www.baidu.com/sugrec?prod=pc&wd=',
    duck: 'https://duckduckgo.com/ac/?type=list&q='
  };
  let timer, request, clockTimer;
  let library, items = [], results = [], shortcuts = [];
  let active = -1, page = 0;

  function updateClock() {
    clearTimeout(clockTimer);
    if (!options.clock) return;
    const now = new Date();
    const [digits,period] = now.toLocaleTimeString(options.hour12 ? 'en-US' : 'en-GB',{
      hour:'2-digit',minute:'2-digit',second:options.seconds ? '2-digit' : undefined
    }).split(/\s/);
    $('time span').textContent = digits;
    $('time small').textContent = period ? ' ' + period : '';
    $('#date').textContent = now.toLocaleDateString(I18n.locale(),{month:'long',day:'numeric',weekday:'long'}).replace('星期','  星期');
    const interval = options.seconds ? 1000 : 60000;
    clockTimer = setTimeout(updateClock,interval - Date.now() % interval);
  }

  function applyOptions() {
    const {style,classList} = document.body;
    for (const key of ['shade','blur','scale','panelScale','fontSize','clockSize','searchSize','searchRadius',
      'searchOpacity','iconRadius','iconSize','iconOpacity','spacing','fontColor']) {
      style.setProperty('--' + key,options[key]);
    }
    for (const key of ['fontShadow','iconShadow','glassIcons','showNames','animation','seconds']) classList.toggle(key,options[key]);
    $('#search').classList.toggle('translucent',options.searchOpacity < 40);
    $('#clock').hidden = !options.clock;
    $('#date').hidden = !options.date;
    $('#search-area').hidden = !options.search;
    $('.modes').hidden = !options.showModes;
    $('#submit').hidden = !options.showSubmit;
    $('#links').hidden = !options.links;
    $('#previous').hidden = $('#next').hidden = !options.arrows;
    $('#shuffle').hidden = !options.shuffle;
    $('[data-list=sites]').hidden = !options.topSites;
    $('[data-list=bookmarks]').hidden = !options.topBookmarks;
    $('[data-list=history]').hidden = !options.topHistory;
    $('#ai').hidden = !options.topAI;
  }

  function updateTaggingHint(needed) {
    const manage = $('#manage');
    manage.classList.toggle('needs-tagging',needed);
    manage.ariaDescription = needed ? t('homeTaggingHint') : null;
    manage.title = needed ? '' : t('homeManage');
  }

  function rememberQuery() {
    if (options.remember && query.value) localStorage.setItem('home-query',query.value);
    else localStorage.removeItem('home-query');
  }

  function settingsChanged(name) {
    if (name === 'import') {
      if (Store.native) return;
      Store.settings().then(settings => updateTaggingHint(!settings));
      return refresh();
    }
    if (name === 'language') {
      bindPreferenceControls();
      renderedLists.clear();
      updateTaggingHint($('#manage').classList.contains('needs-tagging'));
      updateClock();
      updateMode();
      syncSites();
      return;
    }
    const reset = name === 'reset';
    applyOptions();
    if (reset) {
      query.value = '';
      for (const key of Object.keys(suggestUrls)) localStorage.removeItem('suggest:' + key);
    }
    if (reset || name === 'remember') rememberQuery();
    if (reset || ['clock','hour12','seconds'].includes(name)) updateClock();
    if (reset || ['mode','engine','localMatches'].includes(name)) updateMode();
    if (reset || name === 'hdIcons') SiteIcons.sync();
    const resize = ['layout','rows','columns','stars','showAdd'].includes(name);
    if (reset || resize) page = 0;
    if (reset || name === 'sites') syncSites();
    else if (resize || name === 'links' || name === 'pageLimit') renderLinks();
  }

  function updateMode(interactive = false) {
    closeMenus();
    provider = HomeEngines.sync();
    const {mode,engine} = options;
    const local = mode === 'bookmarks';
    const modeSelect = $('#search-prefs [name=mode]');
    for (const button of document.querySelectorAll('[data-mode]')) {
      const key = button.dataset.mode;
      button.setAttribute('aria-pressed',key === mode);
      button.disabled = key !== 'bookmarks' && !provider[key];
      button.title = button.disabled ? t('engineUnsupported') : '';
      modeSelect.querySelector(`[value="${key}"]`).disabled = button.disabled;
    }
    modeSelect.value = mode;
    const info = suggestUrls[engine] ? t('homeSuggestInfo',{name:provider.name,host:new URL(suggestUrls[engine]).host}) : t('engineNoSuggestions');
    $('#suggest-info').textContent = info;
    $('#suggest-hint').textContent = Store.native || !suggestUrls[engine] ? info : t('homeSuggestionsDemo');
    syncSuggestions();
    $('#engine').hidden = local;
    $('#local').hidden = !local;
    query.placeholder = t({web:options.localMatches ? 'homeQuery' : 'homeWebQuery',bookmarks:'quickInputPlaceholder',images:'homeImageQuery',videos:'homeVideoQuery'}[mode],{name:provider.name});
    query.setAttribute('aria-label',query.placeholder);
    $('#clear').hidden = !query.value;
    if (interactive) {
      query.focus();
      suggest();
    }
  }

  function closeMenus() {
    clearTimeout(timer);
    request?.abort();
    engines.hidden = suggestions.hidden = matches.hidden = consent.hidden = true;
    topList.hidden = true;
    $('header [aria-expanded=true]')?.setAttribute('aria-expanded','false');
    $('#engine').setAttribute('aria-expanded','false');
    query.setAttribute('aria-expanded','false');
    query.removeAttribute('aria-activedescendant');
    active = -1;
  }

  function fitSearchMenu() {
    const area = $('#search-area');
    const room = (innerHeight - area.getBoundingClientRect().bottom) * 100 / options.scale;
    area.style.setProperty('--menu-space',room - 22 + 'px');
  }
  window.addEventListener('resize',fitSearchMenu);

  function select(index) {
    matches.children[active]?.setAttribute('aria-selected','false');
    active = index;
    if (active < 0) return query.removeAttribute('aria-activedescendant');
    const row = matches.children[active];
    row.setAttribute('aria-selected','true');
    query.setAttribute('aria-activedescendant',row.id);
    row.scrollIntoView({block:'nearest'});
  }

  function suggestPermission(engine) {
    return {origins:[new URL(suggestUrls[engine]).origin + '/*']};
  }

  async function syncSuggestions() {
    const {engine} = options;
    toggle.disabled = !Store.native || !suggestUrls[engine];
    toggle.checked = !toggle.disabled && localStorage.getItem('suggest:' + engine) === 'on' &&
      await chrome.permissions.contains(suggestPermission(engine));
  }

  async function setSuggestions(enabled) {
    const {engine} = options;
    const granted = enabled && await chrome.permissions.request(suggestPermission(engine)).catch(() => false);
    localStorage.setItem('suggest:' + engine, granted ? 'on' : 'off');
    toggle.checked = granted;
    $('#suggest-hint').textContent = enabled && !granted ? t('homeSuggestionDenied') : $('#suggest-info').textContent;
    if (!preferences.open) {
      query.focus();
      suggest();
    }
  }
  $('#allow').onclick = () => setSuggestions(true);
  $('#ignore').onclick = () => setSuggestions(false);

  function suggest(event) {
    const text = query.value.trim();
    const show = text && !event?.isComposing;
    // 先量可用空间，避免两次输入之间强制渲染收起的建议框。
    if (show) fitSearchMenu();
    closeMenus();
    $('#clear').hidden = !query.value;
    $('#status').textContent = '';
    const {engine,mode} = options;
    const local = mode === 'bookmarks';
    results = [];
    if (!show) return;
    if (local || (mode === 'web' && options.localMatches)) results = Core.search(items,{query:text,filters:[],sort:'quick'}).slice(0,8);
    if (!local && Store.native && suggestUrls[engine]) {
      const state = localStorage.getItem('suggest:' + engine);
      if (!state) consent.hidden = suggestions.hidden = false;
      if (state === 'on') {
        request = new AbortController();
        timer = setTimeout(loadSuggestions,250,engine,text,request.signal);
      }
    }
    renderMatches(text,local);
  }

  async function loadSuggestions(engine,text,signal) {
    if (!await chrome.permissions.contains(suggestPermission(engine))) {
      localStorage.removeItem('suggest:' + engine);
      if (!signal.aborted) consent.hidden = suggestions.hidden = false;
      return;
    }
    let data;
    try {
      const response = await fetch(suggestUrls[engine] + encodeURIComponent(text),{
        signal, credentials:'omit', redirect:'error', cache:'no-store'
      });
      if (!response.ok) return;
      data = await response.json();
    } catch {
      return; // 取消或网络不可用时保留本地匹配。
    }
    if (signal.aborted) return;
    const list = engine === 'baidu' ? data?.g : data?.[1];
    if (!Array.isArray(list)) return;
    const words = list.map(row => engine === 'baidu' ? row?.q : row)
      .filter(word => typeof word === 'string' && word.trim() && word !== text);
    if (!words.length) return;
    // 保留前两条本地结果，键盘已选中的书签不随联想返回移位。
    results.splice(Math.max(2,active + 1),0,...[...new Set(words)].slice(0,5));
    renderMatches(text,false);
    if (active >= 0) select(active);
  }

  function renderMatches(text,local) {
    if (!results.length && !local) return;
    matches.innerHTML = results.map((item,index) => typeof item === 'string' ? `
      <button type="button" class="suggestion" id="result-${index}" role="option" tabindex="-1" aria-selected="false">
        ${icon('search',17)}<strong>${highlight(item,text)}</strong><small>${esc(provider.name)}</small>
      </button>` : `
      <button type="button" id="result-${index}" role="option" tabindex="-1" aria-selected="false" title="${esc(item.url)}">
        ${siteIcon(item)}<span><strong>${highlight(item.title || item.host,text)}</strong>
        <small>${highlight(item.host,text)}${item.note ? ' · ' + highlight(item.note,text) : ''}</small></span>
        ${Core.previewTags(item.tags,text,2).map(tag => `<em>${highlight(tag,text,true)}</em>`).join('')}${icon('bookmark',16)}
      </button>`).join('') || `<p>${esc(t('quickNoMatch'))}</p>`;
    suggestions.hidden = matches.hidden = false;
    query.setAttribute('aria-expanded','true');
    if (local && results.length) select(0);
  }

  function openResult(item,forceNew) {
    if (typeof item !== 'string') return openBookmark(item,forceNew || options.bookmarkNewTab);
    closeMenus();
    const url = provider[options.mode].replace(/%s|\{query\}/g,encodeURIComponent(item));
    if (forceNew || options.searchNewTab) window.open(url,'_blank','noopener,noreferrer');
    else location.assign(url);
  }

  async function openBookmark(item, newTab) {
    closeMenus();
    if (!Store.native) {
      await Store.recordOpen(item.id);
      if (!newTab) return location.assign(item.url);
      window.open(item.url,'_blank','noopener,noreferrer');
      return refresh();
    }
    const ok = await chrome.runtime.sendMessage({type:'open-bookmark', id:item.id, url:item.url, newTab}).catch(() => false);
    if (!ok) $('#status').textContent = t('quickOpenFailed');
  }

  function submitSearch(forceNew) {
    const text = query.value.trim();
    if (active >= 0) return openResult(results[active],forceNew);
    if (!text) return query.focus();
    if (options.mode === 'bookmarks') {
      suggest();
      if (results.length) openResult(results[0],forceNew);
      return;
    }
    openResult(text,forceNew);
  }
  $('#search').onsubmit = event => {
    event.preventDefault();
    submitSearch(false);
  };
  $('#submit').onclick = event => {
    if (!event.shiftKey) return;
    event.preventDefault();
    submitSearch(true);
  };
  query.oninput = event => {
    if (options.remember) rememberQuery();
    suggest(event);
  };
  query.addEventListener('compositionend',suggest);
  query.onclick = suggest;
  query.onkeydown = event => {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === 'Enter' && event.shiftKey) {
      event.preventDefault();
      return submitSearch(true);
    }
    if (!['ArrowDown','ArrowUp'].includes(event.key)) return;
    if (matches.hidden) {
      suggest();
      if (active >= 0) return;
    }
    if (!results.length) return;
    event.preventDefault();
    const step = event.key === 'ArrowDown' ? 1 : -1;
    const start = options.mode === 'bookmarks' ? 0 : -1;
    let next = active + step;
    if (next >= results.length) next = start;
    if (next < start) next = results.length - 1;
    select(next);
  };
  matches.onmousedown = event => event.preventDefault();
  matches.onclick = event => {
    const row = event.target.closest('button');
    if (row) openResult(results[Array.from(matches.children).indexOf(row)],event.shiftKey || event.ctrlKey || event.metaKey);
  };
  $('#clear').onclick = () => {
    query.value = '';
    rememberQuery();
    query.focus();
    suggest();
  };
  $('#engine').onclick = () => {
    const open = engines.hidden;
    closeMenus();
    if (open) fitSearchMenu();
    engines.hidden = !open;
    $('#engine').setAttribute('aria-expanded',open);
    if (open) {
      const selected = engines.querySelector('[aria-pressed=true]');
      selected.scrollIntoView({block:'nearest',container:'nearest'});
      if ($('#engine').matches(':focus-visible')) selected.focus();
    }
  };
  engines.onclick = event => {
    const choice = event.target.closest('[data-provider]');
    if (!choice) return;
    options.engine = choice.dataset.provider;
    saveOptions();
    updateMode(true);
  };
  $('.modes').onclick = event => {
    const button = event.target.closest('[data-mode]');
    if (!button) return;
    options.mode = button.dataset.mode;
    saveOptions();
    updateMode(true);
  };
  document.addEventListener('pointerdown',event => {
    if (!event.target.closest('#search-area, #top-list, [data-list]')) closeMenus();
  });
  document.addEventListener('keydown',event => {
    if (document.querySelector('dialog[open]')) return;
    if (event.key === 'Escape' && gesture) {
      event.preventDefault();
      return finishGesture();
    }
    if (event.key === 'Escape' && $(':popover-open')) return;
    if (event.key === 'Escape' || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k')) {
      event.preventDefault();
      focusHome();
    }
  });

  const links = $('#links');
  const sites = $('#sites');
  const pages = $('#pages');
  const siteMenu = $('#site-menu');
  const siteToast = $('#site-toast');
  const hiddenSites = new Map();
  const renderedLists = new Map();
  let ranked = [], byId = new Map(), pinnedSites = [], orderedSites = [], maxColumns = 9, siteCapacity;
  let editingSite, settingsSite, toastTimer, undoIds = [];

  function siteLayout() {
    return options.layout === 'custom' ? [options.rows,options.columns] : options.layout.split('x').map(Number);
  }

  const siteSize = new ResizeObserver(([entry]) => {
    const columns = Math.max(3,Math.floor(entry.contentRect.width / 72));
    if (!entry.contentRect.width || columns === maxColumns) return;
    const [,requested] = siteLayout();
    const changed = Math.min(requested,columns) !== Math.min(requested,maxColumns);
    maxColumns = columns;
    if (changed) renderLinks();
  });

  function syncSites(reveal) {
    hiddenSites.clear();
    for (const id of options.hiddenSites) {
      const item = byId.get(id);
      if (item && !hiddenSites.has(item.url)) hiddenSites.set(item.url,item);
    }
    pinnedSites = options.pinnedSites.map(id => byId.get(id)).filter(item => item && !hiddenSites.has(item.url));
    orderedSites = options.siteOrder.map(id => byId.get(id)).filter(Boolean);
    $('#reset-site-order').hidden = !orderedSites.length;
    if (undoIds.length && siteToast.matches(':popover-open')) {
      undoIds = undoIds.filter(id => options.hiddenSites.includes(id));
      if (!undoIds.length) siteToast.hidePopover();
    }
    renderSiteLists();
    renderLinks(reveal);
  }

  function renderLinks(reveal) {
    finishGesture();
    const focused = document.activeElement.closest('.site');
    const previousIndex = reveal ? shortcuts.indexOf(reveal) : focused?.dataset.index;
    const target = reveal || shortcuts[previousIndex];
    if (!topList.hidden && topList.dataset.kind === 'sites') closeMenus();
    const [rows,requested] = siteLayout();
    const columns = Math.min(requested,maxColumns);
    const perPage = rows * columns - Number(options.showAdd);
    siteCapacity = options.pageLimit * perPage;
    sites.style.setProperty('--columns',columns);
    const seen = new Set(hiddenSites.keys());
    shortcuts = [];
    for (const item of pinnedSites.concat(orderedSites,ranked)) {
      if ((options.stars && !item.star) || seen.has(item.url)) continue;
      seen.add(item.url);
      shortcuts.push(item);
      if (shortcuts.length === siteCapacity) break;
    }
    const count = Math.max(1,Math.ceil(shortcuts.length / perPage));
    const add = options.showAdd ? `<button class="site add-site" aria-label="${esc(t('homeAdd'))}" title="${esc(t('homeAdd'))}"><span class="disc">${icon('plus',28)}</span><span class="label">${esc(t('homeAdd'))}</span></button>` : '';
    sites.innerHTML = Array.from({length:count},(_,i) => {
      const start = i * perPage;
      const entries = shortcuts.slice(start,start + perPage).map((item,index) => `
        <a class="site" href="${esc(item.url)}" title="${esc(item.title || item.host)}" aria-label="${esc(item.title || item.host)}" data-index="${start + index}">
          <span class="disc">${siteIcon(item)}${pinnedSites.includes(item) ? `<span class="site-pin" title="${t('homePinnedSite')}">${icon('pin',12)}</span>` : ''}</span>
          <span class="label">${esc(item.title || item.host)}</span>
        </a>`).join('');
      return `<div class="site-page">${entries}${add}</div>`;
    }).join('');
    $('#pager').hidden = count < 2;
    pages.innerHTML = count < 2 ? '' : Array.from({length:count},(_,i) =>
      `<button data-page="${i}" aria-label="${esc(t('homePage',{page:i+1}))}"></button>`).join('');
    const index = siteIndex(target);
    showPage(index >= 0 ? Math.floor(index / perPage) : page);
    if (preferences.open && reveal) settingsSite = reveal;
    if ((target || focused) && !preferences.open && !addSite.open) {
      focusSite(index >= 0 ? index : Math.min(previousIndex ?? -1,shortcuts.length - 1));
    }
  }

  function siteIndex(target) {
    return target ? shortcuts.findIndex(item => item.id === target.id || item.url === target.url) : -1;
  }

  function focusSite(index) {
    const current = sites.children[page];
    const tile = current.querySelector(index >= 0 ? `[data-index="${index}"]` : '.add-site') || current.querySelector('.site');
    (options.links && tile || $('#customize')).focus();
  }

  function showPage(next) {
    siteMenu.hidePopover();
    page = Math.max(0,Math.min(next,sites.childElementCount - 1));
    sites.style.setProperty('--offset',-100 * page + '%');
    $('#previous').disabled = page === 0;
    $('#next').disabled = page === sites.childElementCount - 1;
    for (const [i,group] of Array.from(sites.children).entries()) group.inert = i !== page;
    for (const dot of pages.children) dot.setAttribute('aria-pressed',Number(dot.dataset.page) === page);
  }

  $('#previous').onclick = () => showPage(page - 1);
  $('#next').onclick = () => showPage(page + 1);

  // 触控板松手后仍会连续发送惯性滚动事件，每次滑动只翻一页。
  const wheelThreshold = 36;
  let wheelDistance = 0, lastWheel = 0;
  links.addEventListener('wheel',event => {
    if (gesture?.preview) return event.preventDefault();
    if (!pages.childElementCount || event.ctrlKey || event.metaKey) return;
    const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
    if (!horizontal && !event.shiftKey && document.documentElement.scrollHeight > innerHeight) return;
    event.preventDefault();
    if (event.timeStamp - lastWheel > 160) wheelDistance = 0;
    lastWheel = event.timeStamp;
    if (Math.abs(wheelDistance) >= wheelThreshold) return;
    const delta = horizontal ? event.deltaX : event.deltaY;
    wheelDistance += event.deltaMode ? delta * 16 : delta;
    if (Math.abs(wheelDistance) >= wheelThreshold) showPage(page + Math.sign(wheelDistance));
  },{passive:false});

  function moveSite(from,to,origin) {
    const item = shortcuts[from];
    const target = shortcuts[to];
    const pins = options.pinnedSites.filter(id => id !== item.id);
    if (pinnedSites.includes(target)) {
      pins.splice(pins.indexOf(target.id) + Number(from < to),0,item.id);
    } else {
      // 只固定拖动涉及的前缀，后续网站仍按星标和使用情况排序。
      const order = new Set(options.siteOrder);
      for (const entry of shortcuts.slice(0,Math.max(from,to) + 1)) {
        if (!pinnedSites.includes(entry)) order.add(entry.id);
      }
      order.delete(item.id);
      const ids = [...order];
      ids.splice(ids.indexOf(target.id) + Number(from < to),0,item.id);
      options.siteOrder = ids;
    }
    options.pinnedSites = pins;
    HomeSettings.saveSites();
    syncSites(item);
    if (!origin) return;
    const disc = sites.querySelector(`[data-index="${siteIndex(item)}"] .disc`);
    const dest = disc.getBoundingClientRect();
    const zoom = options.scale / 100;
    const dx = (origin.left + origin.right - dest.left - dest.right) / (2 * zoom);
    const dy = (origin.top + origin.bottom - dest.top - dest.bottom) / (2 * zoom);
    const easing = getComputedStyle(disc).getPropertyValue('--ease-glide');
    disc.animate([{translate:`${dx}px ${dy}px`,scale:origin.width / dest.width},{}], {duration:220,easing});
  }

  let gesture, suppressSiteClick;
  sites.onpointerdown = event => {
    if (event.button !== 0 || !event.isPrimary) return;
    suppressSiteClick = false;
    const tile = event.target.closest('a.site');
    if (!tile && !pages.childElementCount) return;
    gesture = {id:event.pointerId,x:event.clientX,y:event.clientY,tile};
    event.target.setPointerCapture(event.pointerId);
    if (tile && shortcuts.length > 1) gesture.hold = setTimeout(beginSiteMove,350);
  };
  sites.onpointermove = event => {
    if (gesture?.id !== event.pointerId) return;
    if (gesture.preview) return updateSiteMove(event.clientX,event.clientY);
    const dx = event.clientX - gesture.x;
    if (!gesture.swiping) {
      if (Math.hypot(dx,event.clientY - gesture.y) < 6) return;
      clearTimeout(gesture.hold);
      gesture.swiping = true;
      sites.setPointerCapture(event.pointerId);
      sites.classList.add('dragging');
    }
    if (!pages.childElementCount) return;
    const edge = dx > 0 ? page === 0 : page === sites.childElementCount - 1;
    sites.style.setProperty('--drag',(edge ? dx * .15 : dx) + 'px');
  };
  sites.onpointerup = sites.onpointercancel = event => {
    if (gesture?.id === event.pointerId) finishGesture(event);
  };
  // 仅在长按生效后接管纵向拖动，平时仍允许触屏滚动页面。
  sites.addEventListener('touchmove',event => {
    if (gesture?.preview && event.cancelable) event.preventDefault();
  },{passive:false});
  window.addEventListener('blur',finishGesture);
  window.addEventListener('resize',finishGesture);

  function beginSiteMove() {
    const {tile,id} = gesture;
    const box = tile.getBoundingClientRect();
    const scale = options.scale / 100;
    const preview = tile.cloneNode(true);
    preview.removeAttribute('href');
    preview.inert = true;
    preview.classList.add('site-preview');
    preview.style.width = box.width / scale + 'px';
    preview.style.left = box.left / scale + 'px';
    preview.style.top = box.top / scale + 'px';
    const slots = [...sites.querySelectorAll('a.site')].map(node => ({node,x:node.offsetLeft,y:node.offsetTop}));
    const from = Number(tile.dataset.index);
    Object.assign(gesture,{preview,slots,from,to:from,page,scale});
    suppressSiteClick = true;
    sites.setPointerCapture(id);
    sites.classList.add('reordering');
    tile.classList.add('site-slot');
    document.body.append(preview);
  }

  function updateSiteMove(x,y) {
    const {preview,scale,from,slots} = gesture;
    preview.style.transform = `translate3d(${(x - gesture.x) / scale}px,${(y - gesture.y) / scale}px,0)`;
    const area = links.getBoundingClientRect();
    const scroll = y < 32 && area.top < -1 ? -10 : y > innerHeight - 32 && area.bottom > innerHeight + 1 ? 10 : 0;
    cancelAnimationFrame(gesture.scroll);
    if (scroll) gesture.scroll = requestAnimationFrame(() => {
      window.scrollBy(0,scroll);
      updateSiteMove(x,y);
    });
    const hit = document.elementFromPoint(x,y);
    if (pages.childElementCount) trackDropPage(hit,x,y,area);
    const tile = hit?.closest('#sites a.site');
    const to = tile ? Number(tile.dataset.index) : -1;
    if (to === gesture.to) return;
    gesture.to = to;
    preview.classList.toggle('outside',to === -1);
    const pin = pinnedSites.includes(shortcuts[to]);
    if (to >= 0 && pin !== pinnedSites.includes(shortcuts[from])) preview.dataset.hint = t(pin ? 'homePinSite' : 'homeUnpinSite');
    else delete preview.dataset.hint;
    const order = slots.slice();
    order.splice(to < 0 ? from : to,0,...order.splice(from,1));
    order.forEach((slot,i) => {
      const dest = slots[i];
      slot.node.style.setProperty('--shift',`${dest.x - slot.x}px ${dest.y - slot.y}px`);
    });
  }

  function trackDropPage(hit,x,y,area) {
    const button = hit?.closest('#pager button:enabled');
    let next;
    if (button) next = button.dataset.page !== undefined ? Number(button.dataset.page) : page + (button.id === 'previous' ? -1 : 1);
    else if (y >= area.top && y <= area.bottom) {
      if (Math.abs(x - area.left) <= 18) next = page - 1;
      if (Math.abs(x - area.right) <= 18) next = page + 1;
    }
    if (next === gesture.next) return;
    clearTimeout(gesture.turn);
    gesture.next = next;
    if (next >= 0 && next < sites.childElementCount && next !== page) {
      gesture.turn = setTimeout(() => showPage(next),450);
    }
  }

  function finishGesture(event) {
    if (!gesture) return;
    const drop = event?.type === 'pointerup';
    if (drop && gesture.preview) updateSiteMove(event.clientX,event.clientY);
    const {hold,turn,preview,slots,tile,from,to,swiping,x,page:startPage} = gesture;
    cancelAnimationFrame(gesture.scroll);
    gesture = null;
    clearTimeout(hold);
    clearTimeout(turn);
    sites.classList.remove('dragging','reordering');
    sites.style.removeProperty('--drag');
    if (preview) {
      const moved = drop && to >= 0 && to !== from;
      const origin = moved && !reducedMotion.matches && preview.querySelector('.disc').getBoundingClientRect();
      preview.remove();
      tile.classList.remove('site-slot');
      for (const slot of slots) slot.node.style.removeProperty('--shift');
      if (moved) moveSite(from,to,origin);
      else if (page !== startPage) showPage(startPage);
    } else if (swiping && drop && Math.abs(event.clientX - x) >= 40) {
      showPage(page - Math.sign(event.clientX - x));
    }
  }

  async function refresh(reveal) {
    library = await Store.load();
    if (!topList.hidden) closeMenus();
    items = library.items.filter(item => Core.safeUrl(item.url));
    byId = new Map(items.map(item => [item.id,item]));
    const pins = options.pinnedSites.filter(id => byId.has(id));
    const hidden = options.hiddenSites.filter(id => byId.has(id));
    const order = options.siteOrder.filter(id => byId.has(id));
    if (reveal?.added && order.length) {
      const added = items.find(item => item.url === reveal.url);
      if (added && !order.includes(added.id)) order.unshift(added.id);
    }
    if (pins.length !== options.pinnedSites.length || hidden.length !== options.hiddenSites.length || order.length !== options.siteOrder.length) {
      options.pinnedSites = pins;
      options.hiddenSites = hidden;
      options.siteOrder = order;
      HomeSettings.saveSites();
    }
    const stars = items.filter(item => item.star).sort((a,b) => b.dateAdded - a.dateAdded);
    ranked = stars.concat(Core.search(items,{query:'',filters:[],sort:'quick'}));
    syncSites(reveal);
    if (addSite.open && !bookmarkPicker.hidden) searchBookmarks(true);
    if (document.activeElement === query && !suggestions.hidden) suggest();
  }

  for (const button of document.querySelectorAll('[data-list]')) {
    button.onclick = () => {
      const open = button.getAttribute('aria-expanded') !== 'true';
      closeMenus();
      if (!open) return;
      const kind = button.dataset.list;
      const list = kind === 'sites' ? shortcuts : kind === 'history' ?
        items.filter(item => item.lastOpened).sort((a,b) => b.lastOpened - a.lastOpened) :
        [...items].sort((a,b) => b.dateAdded - a.dateAdded);
      const rows = list.slice(0,24).map(item => `<a href="${esc(item.url)}" data-id="${esc(item.id)}" title="${esc(item.url)}">
        ${siteIcon(item)}<span>${esc(item.title || item.host)}</span></a>`).join('');
      topList.innerHTML = `<strong>${esc(button.title)}</strong>${rows || `<p>${t(kind === 'history' ? 'homeNoHistory' : 'emptyHere')}</p>`}`;
      topList.dataset.kind = kind;
      topList.hidden = false;
      button.setAttribute('aria-expanded','true');
      if (button.matches(':focus-visible')) topList.querySelector('a')?.focus();
    };
  }
  topList.onclick = event => {
    const link = event.target.closest('a');
    if (!link || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const key = {sites:'siteNewTab',bookmarks:'bookmarkNewTab',history:'historyNewTab'}[topList.dataset.kind];
    openBookmark(items.find(item => item.id === link.dataset.id),event.shiftKey || options[key]);
  };

  function siteInfo(item) {
    return `${siteIcon(item)}<span>${esc(item.title || item.host)}<small>${esc(item.host)}</small></span>`;
  }

  function renderSiteLists() {
    if (!preferences.open || $('#layout').hidden) return;
    renderSiteList('#pinned-sites',pinnedSites,(item,index) => {
      const action = (key,label,symbol,disabled = false) =>
        `<button data-action="${key}" title="${t(label)}" aria-label="${esc(t(label) + ' ' + (item.title || item.host))}" ${disabled ? 'disabled' : ''}>${icon(symbol,16)}</button>`;
      return `<div class="site-info" title="${esc(item.url)}">
        ${siteInfo(item)}
        ${action('up','engineUp','chevron-down',index === 0)}
        ${action('down','engineDown','chevron-down',index === pinnedSites.length - 1)}
        ${action('unpin','homeUnpinSite','pin')}
      </div>`;
    });
    renderSiteList('#hidden-sites',[...hiddenSites.values()],item => `
      <div class="site-info" title="${esc(item.url)}">
        ${siteInfo(item)}
        <button data-restore="${esc(item.id)}" aria-label="${esc(t('homeRestoreSite') + ' ' + (item.title || item.host))}">${t('homeRestoreSite')}</button>
      </div>`);
  }

  function renderSiteList(selector,entries,row) {
    const previous = renderedLists.get(selector) || [];
    if (previous.length === entries.length && entries.every((item,i) => item === previous[i])) return;
    $(selector).innerHTML = entries.map(row).join('');
    renderedLists.set(selector,entries);
  }

  function managePinnedSite(event) {
    const button = event.target.closest('button');
    if (!button) return;
    const pins = event.currentTarget;
    const index = [...pins.children].indexOf(button.parentElement);
    const {action} = button.dataset;
    const order = [...options.pinnedSites];
    const from = order.indexOf(pinnedSites[index].id);
    let next = index;
    if (action === 'unpin') order.splice(from,1);
    else {
      next += action === 'up' ? -1 : 1;
      const to = order.indexOf(pinnedSites[next].id);
      [order[from],order[to]] = [order[to],order[from]];
    }
    options.pinnedSites = order;
    HomeSettings.saveSites();
    syncSites(pinnedSites[index]);
    const row = pins.children[next] || pins.lastElementChild;
    (row?.querySelector(`[data-action="${action}"]:enabled`) || row?.querySelector('button:enabled') || $('#layout-tab')).focus();
  }

  function siteNotice(message,restoreIds = []) {
    clearTimeout(toastTimer);
    undoIds = restoreIds;
    siteToast.textContent = t(message);
    if (undoIds.length) siteToast.insertAdjacentHTML('beforeend',`<button data-restore>${t('homeUndo')}</button>`);
    siteToast.showPopover();
    toastTimer = setTimeout(() => siteToast.hidePopover(),4000);
  }

  function restoreSite(event) {
    const button = event.target.closest('[data-restore]');
    if (!button) return;
    const list = $('#hidden-sites');
    const index = [...list.children].indexOf(button.parentElement);
    const item = byId.get(button.dataset.restore || undoIds[0]);
    siteToast.hidePopover();
    if (button.dataset.restore) restoreUrl(item.url);
    else {
      options.hiddenSites = options.hiddenSites.filter(id => !undoIds.includes(id));
      HomeSettings.saveSites();
    }
    syncSites(item);
    if (preferences.open) ((list.children[index] || list.lastElementChild)?.querySelector('button') || $('#layout-tab')).focus();
  }

  function restoreUrl(url) {
    options.hiddenSites = options.hiddenSites.filter(id => byId.get(id)?.url !== url);
    HomeSettings.saveSites();
  }

  function positionSiteMenu(tile) {
    const box = tile.getBoundingClientRect();
    const edge = 8;
    const width = document.documentElement.clientWidth;
    const height = document.documentElement.clientHeight;
    const menuWidth = siteMenu.offsetWidth;
    const right = box.right + menuWidth + edge * 2 <= width;
    const left = box.left >= menuWidth + edge * 2 && (!right || box.left < width - box.right);
    const above = box.top > height - box.bottom;
    const room = above ? box.top : height - box.bottom;
    // 窄屏两侧都放不下时，优先保留原格子，菜单内部可滚动。
    siteMenu.style.maxHeight = right || left ? '' : Math.min(height - edge * 2,Math.max(140,room - edge * 2)) + 'px';
    siteMenu.classList.remove('compact');
    if (siteMenu.scrollHeight > siteMenu.clientHeight) siteMenu.classList.add('compact');
    const menuHeight = siteMenu.offsetHeight;
    const x = left ? box.left - menuWidth - edge : right ? box.right + edge : (box.left + box.right - menuWidth) / 2;
    const y = right || left ? box.top : above ? box.top - menuHeight - edge : box.bottom + edge;
    siteMenu.style.left = Math.max(edge,Math.min(x,width - menuWidth - edge)) + 'px';
    siteMenu.style.top = Math.max(edge,Math.min(y,height - menuHeight - edge)) + 'px';
    siteMenu.style.transformOrigin = left ? 'right top' : right ? 'left top' : above ? 'center bottom' : 'center top';
    siteMenu.scrollTop = 0;
  }

  sites.oncontextmenu = event => {
    const tile = event.target.closest('.site');
    if (!tile) return;
    event.preventDefault();
    if (gesture?.preview) return;
    closeMenus();
    siteMenu.hidePopover();
    siteToast.hidePopover();
    tile.focus({preventScroll:true});
    const item = shortcuts[tile.dataset.index];
    const pinned = pinnedSites.includes(item);
    const action = (key,label,symbol,disabled = false) =>
      `<button role="menuitem" tabindex="-1" data-action="${key}" ${disabled ? 'disabled' : ''}>${icon(symbol,17)}${t(label)}</button>`;
    siteMenu.innerHTML = item ? `
      <div class="site-info" title="${esc(item.title || item.host)}" aria-hidden="true">${siteInfo(item)}</div>
      ${action('open','omniboxNew','external-link')}
      ${action('copy','copyUrl','copy')}
      <hr>
      ${action('pin',pinned ? 'homeUnpinSite' : 'homePinSite','pin')}
      ${pinned && pinnedSites.length > 1 ? action('reorder','homeReorderSites','arrow-down-wide-narrow') : ''}
      ${action('star',item.star ? 'unstar' : 'addStar','star')}
      ${action('edit','editBookmark','pencil',item.readOnly)}
      <hr>
      ${action('hide','homeHideSite','x')}` :
      action('add','homeAdd','plus') + (hiddenSites.size ? action('removed','homeHiddenSites','rotate-ccw') : '') +
      action('layout','homeSiteLayout','layout-grid');
    siteMenu.onclick = click => {
      const button = click.target.closest('button');
      if (!button) return;
      siteMenu.hidePopover();
      siteAction(button.dataset.action,item);
    };
    siteMenu.setAttribute('aria-label',tile.getAttribute('aria-label'));
    siteMenu.onbeforetoggle = event => tile.classList.toggle('menu-open',event.newState === 'open');
    siteMenu.showPopover();
    positionSiteMenu(tile);
    siteMenu.querySelector('button').focus({preventScroll:true});
  };
  siteMenu.onkeydown = event => {
    if (event.key === 'Tab') return siteMenu.hidePopover();
    if (!['ArrowUp','ArrowDown','Home','End'].includes(event.key)) return;
    event.preventDefault();
    const buttons = [...siteMenu.querySelectorAll('button:enabled')];
    const current = buttons.indexOf(event.target);
    const next = {ArrowUp:current - 1,ArrowDown:current + 1,Home:0,End:-1}[event.key];
    buttons.at(next % buttons.length).focus();
  };
  window.addEventListener('scroll',() => siteMenu.hidePopover());
  window.addEventListener('resize',() => siteMenu.hidePopover());

  async function siteAction(action,item) {
    if (action === 'open') return openBookmark(item,true);
    if (action === 'edit' || action === 'add') return editSite(item);
    if (['layout','reorder','removed'].includes(action)) {
      settingsSite = item;
      preferences.addEventListener('close',() => {
        if (document.activeElement === document.body || preferences.contains(document.activeElement)) focusSite(siteIndex(settingsSite));
      },{once:true});
      $('#customize').click();
      $('#layout-tab').click();
      if (action === 'layout') return;
      const row = action === 'reorder' ? $('#pinned-sites').children[pinnedSites.indexOf(item)] : $('#hidden-sites').firstElementChild;
      row.closest('details').open = true;
      row.scrollIntoView({block:'center'});
      row.querySelector('button:enabled').focus({preventScroll:true});
      return;
    }
    if (action === 'copy') {
      try {
        await navigator.clipboard.writeText(item.url);
        siteNotice('urlCopied');
      } catch { siteNotice('quickCopyFailed'); }
      return;
    }
    if (action === 'star') {
      await Store.change(data => Store.patch(data,item.id,{star:!item.star}));
      siteNotice(item.star ? 'homeUnstarred' : 'homeStarred');
      if (!Store.native) await refresh();
      return;
    }
    if (action === 'pin') {
      const pinned = options.pinnedSites;
      if (pinned.includes(item.id)) options.pinnedSites = pinned.filter(id => id !== item.id);
      else {
        options.pinnedSites = [item.id,...pinned];
        page = 0;
      }
    } else if (action === 'hide') {
      // 同一网址可能存于多个文件夹，删掉其中一份后仍要保持隐藏。
      const copies = items.filter(other => other.url === item.url && other.id !== item.id);
      const ids = [item.id,...copies.map(other => other.id)];
      options.hiddenSites = [...ids,...options.hiddenSites];
      siteNotice('homeSiteHidden',ids);
    }
    HomeSettings.saveSites();
    syncSites(item);
  }

  const siteSource = $('#site-source');
  const customSite = $('#custom-site');
  const bookmarkPicker = $('#bookmark-picker');
  const bookmarkQuery = $('#bookmark-query');
  const bookmarkResults = $('#bookmark-results');
  const saveSite = addSite.querySelector('[type=submit]');
  const siteError = addSite.querySelector('[role=alert]');
  let bookmarkMatches = [], bookmarkIndex = -1;

  function editSite(item) {
    editingSite = item;
    const form = addSite.querySelector('form');
    form.reset();
    $('#add-title').textContent = t(item ? 'editBookmark' : 'homeAdd');
    form.querySelector('.hint').textContent = item ? t('homeEditHint',{folder:item.folder}) : t('homeAddHint');
    siteSource.hidden = !!item;
    setSiteSource('custom');
    if (item) {
      form.elements.url.value = item.url;
      form.elements.title.value = item.title;
    }
    addSite.showModal();
  }

  function setSiteSource(source) {
    for (const button of siteSource.children) button.setAttribute('aria-pressed',button.dataset.source === source);
    const pick = source === 'bookmark';
    customSite.hidden = customSite.disabled = pick;
    bookmarkPicker.hidden = !pick;
    siteError.textContent = '';
    saveSite.disabled = false;
    saveSite.textContent = t('save');
    if (pick) searchBookmarks(true);
    if (addSite.open) (pick ? bookmarkQuery : customSite.querySelector('input')).focus();
  }

  function searchBookmarks(keepSelection = false) {
    const selectedId = keepSelection && bookmarkMatches[bookmarkIndex]?.id;
    const scrollTop = selectedId ? bookmarkResults.scrollTop : 0;
    const text = bookmarkQuery.value.trim();
    const found = text ? Core.search(items,{query:text,filters:[],sort:'quick'}) : ranked;
    const seen = new Set();
    // 先搜索再去重，同一网址存于多个文件夹时可以搜到指定的那一份。
    bookmarkMatches = found.filter(({url}) => !seen.has(url) && seen.add(url));
    if (!text) {
      const onHome = new Set(shortcuts.map(item => item.url));
      bookmarkMatches.sort((a,b) => onHome.has(a.url) - onHome.has(b.url));
    }
    bookmarkResults.replaceChildren();
    bookmarkQuery.removeAttribute('aria-activedescendant');
    bookmarkIndex = -1;
    siteError.textContent = '';
    const empty = $('#bookmark-empty');
    empty.hidden = !!bookmarkMatches.length;
    const index = selectedId ? bookmarkMatches.findIndex(item => item.id === selectedId) : 0;
    saveSite.disabled = !bookmarkMatches.length || index < 0;
    if (saveSite.disabled) saveSite.textContent = t('homeAdd');
    if (!bookmarkMatches.length) {
      empty.textContent = t(items.length ? 'quickNoMatch' : 'quickNoBookmarks');
      return;
    }
    appendBookmarks(index + 1);
    bookmarkResults.scrollTop = scrollTop;
    selectBookmark(index);
  }

  function appendBookmarks(minimum = 0) {
    const start = bookmarkResults.childElementCount;
    const text = bookmarkQuery.value.trim();
    const rows = bookmarkMatches.slice(start,Math.max(start + 40,minimum)).map((item,i) => {
      const tags = Core.previewTags(item.tags,text,2).map(tag => highlight(tag,text,true));
      const details = [highlight(item.url.replace(/^https?:\/\//,''),text),highlight(item.folder,text),...tags];
      return `<div class="site-info" role="option" id="bookmark-${start+i}" aria-selected="false" data-index="${start+i}" title="${esc(item.url)}">
        ${siteIcon(item)}<span>${highlight(item.title || item.host,text)}<small>${details.join(' · ')}</small></span>
        ${siteIndex(item) >= 0 ? `<em>${t('homeOnPage')}</em>` : ''}${icon('check',17)}
      </div>`;
    }).join('');
    bookmarkResults.insertAdjacentHTML('beforeend',rows);
  }

  function selectBookmark(index) {
    if (index < 0 || index >= bookmarkMatches.length) return;
    bookmarkResults.children[bookmarkIndex]?.setAttribute('aria-selected','false');
    bookmarkIndex = index;
    if (index >= bookmarkResults.childElementCount) appendBookmarks();
    const row = bookmarkResults.children[index];
    row.setAttribute('aria-selected','true');
    bookmarkQuery.setAttribute('aria-activedescendant',row.id);
    row.scrollIntoView({block:'nearest',container:'nearest'});
    const item = bookmarkMatches[index];
    saveSite.disabled = false;
    saveSite.textContent = siteIndex(item) >= 0 ?
      t(item.star ? 'homeLocateSite' : 'addStar') : t(item.star ? 'homeAdd' : 'homeAddStar');
    siteError.textContent = '';
  }

  siteSource.onclick = event => {
    const button = event.target.closest('button');
    if (button?.getAttribute('aria-pressed') === 'false') setSiteSource(button.dataset.source);
  };
  bookmarkQuery.oninput = event => { if (!event.isComposing) searchBookmarks(); };
  bookmarkQuery.addEventListener('compositionend',() => searchBookmarks());
  bookmarkQuery.onkeydown = event => {
    if (event.isComposing || event.keyCode === 229 || !['ArrowDown','ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    selectBookmark(bookmarkIndex + (event.key === 'ArrowDown' ? 1 : -1));
  };
  bookmarkResults.onclick = event => {
    const row = event.target.closest('[role=option]');
    if (!row) return;
    selectBookmark(Number(row.dataset.index));
    bookmarkQuery.focus({preventScroll:true});
  };
  bookmarkResults.onscroll = () => {
    const {childElementCount,scrollTop,clientHeight,scrollHeight} = bookmarkResults;
    if (childElementCount < bookmarkMatches.length && scrollTop + clientHeight >= scrollHeight - 100) appendBookmarks();
  };
  addSite.onclose = () => {
    bookmarkMatches = [];
    bookmarkResults.replaceChildren();
  };

  sites.onclick = event => {
    if (suppressSiteClick && event.detail) return event.preventDefault();
    const link = event.target.closest('a');
    if (link) {
      if (event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      openBookmark(shortcuts[link.dataset.index],event.shiftKey || options.siteNewTab);
    } else if (event.target.closest('.add-site')) editSite();
  };
  pages.onclick = event => {
    const dot = event.target.closest('button');
    if (dot) showPage(Number(dot.dataset.page));
  };
  addSite.querySelector('[type=button]').onclick = () => addSite.close();
  addSite.querySelector('form').onsubmit = async event => {
    event.preventDefault();
    const fields = event.target.elements;
    const selected = bookmarkPicker.hidden ? null : bookmarkMatches[bookmarkIndex];
    const url = selected ? selected.url : fields.url.value.trim();
    if (!selected && !Core.safeUrl(url)) {
      siteError.textContent = t('invalidUrl');
      return;
    }
    const address = selected ? url : new URL(url).href;
    const saved = selected || items.find(item => item.url === address);
    if (editingSite && editingSite.url !== address && saved) {
      siteError.textContent = t('homeDuplicateSite');
      return;
    }
    const adding = !editingSite && siteIndex(saved) < 0;
    if (adding && shortcuts.length === siteCapacity && shortcuts.every(item => pinnedSites.includes(item))) {
      siteError.textContent = t('homeAllPinned');
      return;
    }
    setBusy(event.submitter,true);
    try {
      if (saved && !editingSite) {
        if (!saved.star) await Store.change(data => Store.patch(data,saved.id,{star:true}));
        if (adding) {
          options.siteOrder = [saved.id,...options.siteOrder.filter(id => byId.get(id)?.url !== address)];
          restoreUrl(address);
        }
      } else {
        const title = fields.title.value.trim() || Core.host(address);
        await Store.edit(editingSite,{title,url:address,parentId:editingSite?.parentId || library.folders[0].id},editingSite ? {} : {star:true});
      }
      if (!editingSite) page = 0;
      addSite.close();
      await refresh({url:address,added:!editingSite && !saved});
    } catch (err) {
      siteError.textContent = err.message;
    } finally {
      setBusy(event.submitter,false);
    }
  };
  function bindPreferenceControls() {
    $('#pinned-sites').onclick = managePinnedSite;
    $('#hidden-sites').onclick = siteToast.onclick = restoreSite;
    toggle = $('#suggest-toggle');
    toggle.onchange = () => setSuggestions(toggle.checked);
    $('#manage-engines').onclick = $('#manage-engines-pref').onclick = () => {
      closeMenus();
      HomeEngines.open();
    };
  }

  $('#customize').onclick = () => {
    closeMenus();
    HomeSettings.sync();
    syncSuggestions();
    preferences.showModal();
    renderSiteLists();
  };

  function focusHome() {
    siteMenu.hidePopover();
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    closeMenus();
    if (!options.search) return $('#customize').focus();
    query.focus();
    query.select();
  }
  if (Store.native) chrome.tabs.getCurrent().then(tab => {
    chrome.runtime.onMessage.addListener((message,sender,respond) => {
      if (message.type !== 'focus-home' || message.tabId !== tab.id) return;
      if (!message.shortcut || !ShortcutSettings.testPassed()) focusHome();
      respond(true);
    });
  });
  for (const node of document.querySelectorAll('[data-icon]')) node.innerHTML = icon(node.dataset.icon,node.id === 'submit' ? 23 : 19);
  applyOptions();
  Store.theme();
  Store.language().then(() => {
    I18n.apply();
    if (Store.native) {
      // 只查是否保存过打标设置，不读取模型密钥。选择本地规则或仅手动打标也算已配置。
      chrome.storage.local.getBytesInUse('ai').then(bytes => updateTaggingHint(!bytes));
      chrome.storage.local.onChanged.addListener(({ai}) => {
        if (ai) updateTaggingHint(!ai.newValue);
      });
    } else Store.settings().then(settings => updateTaggingHint(!settings));
    HomeSettings.init(settingsChanged,renderSiteLists);
    siteSize.observe(links);
    bindPreferenceControls();
    HomeEngines.init(updateMode);
    $('#engine-manager').onclose = () => { if (!preferences.open) query.focus(); };
    if (options.remember) query.value = localStorage.getItem('home-query') || '';
    updateClock();
    updateMode();
    if (options.search && options.focus) query.focus();
    // 表单保存会同时触发书签和存储通知，提交完成后本页只刷新一次并定位到目标网站。
    Store.watch(() => {
      if (!addSite.querySelector('[aria-busy=true]')) refresh();
    });
    return refresh();
  }).catch(() => { $('#status').textContent = t('quickLoadFailed'); });
})();
