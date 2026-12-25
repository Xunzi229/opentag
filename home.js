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
  const providers = {
    google: {name:'Google', web:'https://www.google.com/search?q=', images:'https://www.google.com/search?udm=2&q=', videos:'https://www.google.com/search?udm=7&q='},
    bing: {name:'Bing', web:'https://www.bing.com/search?q=', images:'https://www.bing.com/images/search?q=', videos:'https://www.bing.com/videos/search?q='},
    baidu: {name:'百度', web:'https://www.baidu.com/s?wd=', images:'https://image.baidu.com/search/index?tn=baiduimage&word=', videos:'https://www.baidu.com/sf/vsearch?pd=video&wd='},
    duck: {name:'DuckDuckGo', web:'https://duckduckgo.com/?q=', images:'https://duckduckgo.com/?iax=images&ia=images&q=', videos:'https://duckduckgo.com/?iax=videos&ia=videos&q='}
  };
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

  function rememberQuery() {
    if (options.remember && query.value) localStorage.setItem('home-query',query.value);
    else localStorage.removeItem('home-query');
  }

  function settingsChanged(name) {
    const reset = name === 'reset';
    applyOptions();
    if (reset) query.value = '';
    if (reset || name === 'remember') rememberQuery();
    if (reset || ['clock','hour12','seconds'].includes(name)) updateClock();
    if (reset || ['mode','engine','localMatches'].includes(name)) {
      updateMode();
      syncSuggestions();
    }
    if (reset || name === 'hdIcons') SiteIcons.sync();
    if (reset || ['layout','rows','columns','stars','showAdd'].includes(name)) {
      page = 0;
      renderLinks();
    } else if (name === 'links') renderLinks();
  }

  function engineIcon(key) {
    return `<span class="provider ${key}" aria-hidden="true">${{google:'G',bing:'b',baidu:'du',duck:'D'}[key]}</span>`;
  }

  function updateMode(interactive = false) {
    const {mode, engine} = options;
    for (const button of document.querySelectorAll('[data-mode]')) button.setAttribute('aria-pressed',button.dataset.mode === mode);
    const local = mode === 'bookmarks';
    const provider = providers[engine];
    const info = t('homeSuggestInfo',{name:provider.name,host:new URL(suggestUrls[engine]).host});
    $('#suggest-info').textContent = info;
    $('#suggest-hint').textContent = Store.native ? info : t('homeSuggestionsDemo');
    $('#engine').hidden = local;
    $('#engine').title = provider.name + ' · ' + t('homeEngine');
    $('#engine').setAttribute('aria-label',$('#engine').title);
    $('#engine').innerHTML = engineIcon(engine) + icon('chevron-down',14);
    $('#local').hidden = !local;
    query.placeholder = t({web:options.localMatches ? 'homeQuery' : 'homeWebQuery',bookmarks:'quickInputPlaceholder',images:'homeImageQuery',videos:'homeVideoQuery'}[mode],{name:provider.name});
    query.setAttribute('aria-label',query.placeholder);
    engines.innerHTML = Object.entries(providers).map(([key,entry]) =>
      `<button data-provider="${key}" aria-pressed="${key === engine}">${engineIcon(key)}${entry.name}${key === engine ? icon('check',17) : ''}</button>`).join('');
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
    toggle.checked = Store.native && localStorage.getItem('suggest:' + engine) === 'on' &&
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
    closeMenus();
    const text = query.value.trim();
    $('#clear').hidden = !query.value;
    $('#status').textContent = '';
    const {engine,mode} = options;
    const local = mode === 'bookmarks';
    results = [];
    if (!text || event?.isComposing) return;
    fitSearchMenu();
    if (local || (mode === 'web' && options.localMatches)) results = Core.search(items,{query:text,filters:[],sort:'quick'}).slice(0,8);
    if (!local && Store.native) {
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
        ${icon('search',17)}<strong>${highlight(item,text)}</strong><small>${providers[options.engine].name}</small>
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
    const url = providers[options.engine][options.mode] + encodeURIComponent(item);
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
  query.oncompositionend = suggest;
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
    if (open && $('#engine').matches(':focus-visible')) engines.querySelector('[aria-pressed=true]').focus();
  };
  engines.onclick = event => {
    const choice = event.target.closest('button');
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
    if (event.key === 'Escape' || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k')) {
      event.preventDefault();
      focusHome();
    }
  });

  const links = $('#links');
  const sites = $('#sites');
  const pages = $('#pages');
  let ranked = [], maxColumns = 9;

  new ResizeObserver(([entry]) => {
    const columns = Math.max(3,Math.floor(entry.contentRect.width / 72));
    if (!entry.contentRect.width || columns === maxColumns) return;
    maxColumns = columns;
    renderLinks();
  }).observe(links);

  function renderLinks() {
    const [rows,requested] = options.layout === 'custom' ? [options.rows,options.columns] : options.layout.split('x').map(Number);
    const columns = Math.min(requested,maxColumns);
    const perPage = rows * columns - Number(options.showAdd);
    sites.style.setProperty('--columns',columns);
    shortcuts = (options.stars ? ranked.filter(item => item.star) : ranked).slice(0,3 * perPage);
    const count = Math.max(1,Math.ceil(shortcuts.length / perPage));
    const add = options.showAdd ? `<button class="site add-site" aria-label="${esc(t('homeAdd'))}" title="${esc(t('homeAdd'))}"><span class="disc">${icon('plus',28)}</span><span class="label">${esc(t('homeAdd'))}</span></button>` : '';
    sites.innerHTML = Array.from({length:count},(_,i) => {
      const start = i * perPage;
      const entries = shortcuts.slice(start,start + perPage).map((item,index) => `
        <a class="site" href="${esc(item.url)}" title="${esc(item.title || item.host)}" aria-label="${esc(item.title || item.host)}" data-index="${start + index}">
          <span class="disc">${siteIcon(item)}</span><span class="label">${esc(item.title || item.host)}</span>
        </a>`).join('');
      return `<div class="site-page">${entries}${add}</div>`;
    }).join('');
    $('#pager').hidden = count < 2;
    pages.innerHTML = count < 2 ? '' : Array.from({length:count},(_,i) =>
      `<button data-page="${i}" aria-label="${esc(t('homePage',{page:i+1}))}"></button>`).join('');
    showPage(page);
  }

  function showPage(next) {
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

  let dragStart;
  sites.onpointerdown = event => {
    if (!pages.childElementCount || event.button !== 0 || !event.isPrimary) return;
    dragStart = event.clientX;
    event.target.setPointerCapture(event.pointerId);
  };
  sites.onpointermove = event => {
    if (dragStart === undefined || !event.isPrimary) return;
    const dx = event.clientX - dragStart;
    if (!sites.classList.contains('dragging')) {
      if (Math.abs(dx) < 6) return;
      // 拖动后由容器接收松手事件，避免触发图标的点击。
      sites.setPointerCapture(event.pointerId);
      sites.classList.add('dragging');
    }
    const edge = dx > 0 ? page === 0 : page === sites.childElementCount - 1;
    sites.style.setProperty('--drag',(edge ? dx * .15 : dx) + 'px');
  };
  sites.onpointerup = sites.onpointercancel = event => {
    if (dragStart === undefined || !event.isPrimary) return;
    const dx = event.clientX - dragStart;
    dragStart = undefined;
    sites.classList.remove('dragging');
    sites.style.removeProperty('--drag');
    if (event.type === 'pointerup' && Math.abs(dx) >= 40) showPage(page - Math.sign(dx));
  };

  async function refresh() {
    library = await Store.load();
    if (!topList.hidden) closeMenus();
    items = library.items.filter(item => Core.safeUrl(item.url));
    const stars = items.filter(item => item.star).sort((a,b) => b.dateAdded - a.dateAdded);
    const seen = new Set();
    ranked = [];
    for (const item of stars.concat(Core.search(items,{query:'',filters:[],sort:'quick'}))) {
      if (seen.has(item.url)) continue;
      seen.add(item.url);
      ranked.push(item);
    }
    renderLinks();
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

  sites.onclick = event => {
    const link = event.target.closest('a');
    if (link) {
      if (event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      openBookmark(shortcuts[link.dataset.index],event.shiftKey || options.siteNewTab);
    } else if (event.target.closest('.add-site')) {
      addSite.querySelector('form').reset();
      addSite.querySelector('[role=alert]').textContent = '';
      addSite.showModal();
    }
  };
  pages.onclick = event => {
    const dot = event.target.closest('button');
    if (dot) showPage(Number(dot.dataset.page));
  };
  addSite.querySelector('[type=button]').onclick = () => addSite.close();
  addSite.querySelector('form').onsubmit = async event => {
    event.preventDefault();
    const fields = event.target.elements;
    const url = fields.url.value.trim();
    const error = addSite.querySelector('[role=alert]');
    if (!Core.safeUrl(url)) {
      error.textContent = t('invalidUrl');
      return;
    }
    setBusy(event.submitter,true);
    try {
      const address = new URL(url).href;
      const saved = items.find(item => item.url === address);
      if (saved) await Store.change(data => Store.patch(data,saved.id,{star:true}));
      else await Store.edit(null,{title:fields.title.value.trim() || Core.host(address), url:address, parentId:library.folders[0].id},{star:true});
      page = 0;
      await refresh();
      addSite.close();
    } catch (err) {
      error.textContent = err.message;
    } finally {
      setBusy(event.submitter,false);
    }
  };
  $('#customize').onclick = () => {
    closeMenus();
    HomeSettings.sync();
    syncSuggestions();
    preferences.showModal();
  };

  function focusHome() {
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    closeMenus();
    if (!options.search) return $('#customize').focus();
    query.focus();
    query.select();
  }
  if (Store.native) chrome.tabs.getCurrent().then(tab => {
    chrome.runtime.onMessage.addListener((message,sender,respond) => {
      if (message.type !== 'focus-home' || message.tabId !== tab.id) return;
      focusHome();
      respond(true);
    });
  });
  for (const node of document.querySelectorAll('[data-icon]')) node.innerHTML = icon(node.dataset.icon,node.id === 'submit' ? 23 : 19);
  applyOptions();
  Store.theme();
  Store.language().then(() => {
    I18n.apply();
    HomeSettings.init(providers,settingsChanged);
    toggle = $('#suggest-toggle');
    toggle.onchange = () => setSuggestions(toggle.checked);
    if (options.remember) query.value = localStorage.getItem('home-query') || '';
    updateClock();
    updateMode();
    if (options.search && options.focus) query.focus();
    Store.watch(refresh);
    return refresh();
  }).catch(() => { $('#status').textContent = t('quickLoadFailed'); });
})();
