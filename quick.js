const QuickSearch = (() => {
  const standalone = document.body.classList.contains('quick-window');
  const embedded = standalone && window !== window.top;
  if (embedded) document.documentElement.classList.add('quick-embedded');
  const source = embedded ? null : new URLSearchParams(location.search).get('source');
  let overlayPort;
  const panel = document.createElement(standalone ? 'section' : 'dialog');
  panel.className = 'quick-panel';
  panel.setAttribute('aria-label','快捷搜索书签');
  panel.innerHTML = `
    <div class="quick-head">${icon('search',23)}
      <input id="quick-input" type="text" role="combobox" aria-label="搜索所有书签，支持全拼和首字母" aria-autocomplete="list" aria-expanded="true" aria-controls="quick-list" placeholder="搜索书签、标签、网址，支持全拼和首字母…" autocomplete="off" spellcheck="false">
      <button type="button" aria-label="关闭快捷搜索" title="关闭快捷搜索">Esc</button>
    </div>
    <div id="quick-status" role="status"></div>
    <div id="quick-list" role="listbox" aria-label="匹配的书签"></div>`;
  document.body.append(panel);
  const input = panel.querySelector('input');
  const list = panel.querySelector('#quick-list');
  const status = panel.querySelector('#quick-status');
  let items = [];
  let results = [];
  let active = -1;
  let opening = false;
  let request = 0;

  function appendResults(until) {
    const start = list.children.length;
    const html = results.slice(start,until).map((item,offset) => {
      const index = start + offset;
      const title = item.title || item.host;
      const tags = Core.previewTags(item.tags, input.value, 2).map(tag => `<span class="quick-tag">${esc(tag)}</span>`).join('');
      const usage = item.lastOpened ? `最近打开：${new Date(item.lastOpened).toLocaleString('zh-CN')} · OpenTag 内打开 ${item.openCount} 次` : '';
      return `<div class="quick-item" id="quick-${index}" role="option" aria-selected="false" data-index="${index}" title="${esc(item.url)}">
        ${siteIcon(item)}<div class="quick-label"><strong>${esc(title)}</strong><span title="${esc(usage || item.url)}">${esc(item.host)} · ${esc(item.folder)}</span></div>
        ${item.star ? icon('star',15) : ''}${tags}<span class="quick-enter">↵</span></div>`;
    }).join('');
    list.insertAdjacentHTML('beforeend',html);
  }

  function select(index, scroll = true) {
    if (!results.length) return;
    list.children[active]?.setAttribute('aria-selected','false');
    active = (index + results.length) % results.length;
    if (active >= list.children.length) appendResults(active + 40);
    const row = list.children[active];
    row.setAttribute('aria-selected','true');
    input.setAttribute('aria-activedescendant',row.id);
    if (scroll) row.scrollIntoView({ block:'nearest', container:'nearest' });
  }

  function render() {
    const query = input.value.trim().toLowerCase();
    results = Core.search(items,{query, filters:[], sort:'quick'});
    list.replaceChildren();
    input.removeAttribute('aria-activedescendant');
    active = -1;
    if (!results.length) {
      status.textContent = items.length ? '没有匹配的书签，试试其他关键词' : '暂无可打开的网页书签';
      return;
    }
    status.textContent = query ? `找到 ${results.length} 个书签` : `最近打开与常用 · 共 ${results.length} 个`;
    appendResults(40);
    list.scrollTop = 0;
    select(0,false);
  }

  function applyOpacity(value) {
    if (standalone) return;
    const pct = Math.min(100, Math.max(40, Math.round(Number(value) || Store.defaultQuickOpacity)));
    const blur = pct < 100 ? Math.round(12 + (100 - pct) * 0.16) : 0;
    panel.style.setProperty('--quick-bg-alpha', String(pct / 100));
    panel.style.setProperty('--quick-bg-blur', `${blur}px`);
    panel.style.setProperty('--quick-bg-border', pct < 100 ? '0.55' : '0');
  }

  async function show() {
    if (!standalone && panel.open) return;
    const current = ++request;
    opening = false;
    items = [];
    results = [];
    input.value = '';
    list.replaceChildren();
    status.textContent = '正在读取书签…';
    if (!standalone) {
      Store.quickOpacity().then(applyOpacity);
      panel.showModal();
    }
    input.focus({preventScroll:true});
    try {
      const data = await Store.load();
      if (current !== request) return;
      items = data.items.filter(item => Core.safeUrl(item.url));
      render();
    } catch {
      status.textContent = '读取书签失败，请重新打开快捷搜索';
    }
  }

  function dismiss() {
    request++;
    if (overlayPort) overlayPort.postMessage('close');
    else if (standalone) window.close();
    else panel.close();
  }

  async function openResult(index) {
    const item = results[index];
    if (!item || opening) return;
    opening = true;
    try {
      if (Store.native) {
        const windowId = standalone && source !== null ? Number(source) : undefined;
        const opened = await chrome.runtime.sendMessage({type:'open-bookmark', id:item.id, url:item.url, windowId});
        if (!opened) throw new Error('打开失败');
      } else {
        window.open(item.url,'_blank','noopener,noreferrer');
        await Store.recordOpen(item.id).catch(() => console.warn('未能保存书签打开记录'));
      }
      dismiss();
    } catch {
      opening = false;
      status.textContent = '打开失败，请重新选择书签';
    }
  }

  input.addEventListener('input',render);
  input.addEventListener('keydown',event => {
    if (event.isComposing || event.keyCode === 229) return;
    if (!['ArrowDown','ArrowUp','Enter','Escape'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') dismiss();
    else if (event.key === 'Enter') { if (!event.repeat) openResult(active); }
    else select(active + (event.key === 'ArrowDown' ? 1 : -1));
  });
  list.addEventListener('scroll',() => {
    if (list.children.length < results.length && list.scrollTop + list.clientHeight >= list.scrollHeight - 100) appendResults(list.children.length + 40);
  });
  list.addEventListener('pointermove',event => {
    const row = event.target.closest('.quick-item');
    if (row && (event.movementX || event.movementY)) select(Number(row.dataset.index),false);
  });
  list.addEventListener('mousedown',event => event.preventDefault());
  list.addEventListener('click',event => {
    const row = event.target.closest('.quick-item');
    if (row) openResult(Number(row.dataset.index));
  });
  panel.querySelector('button').onclick = dismiss;
  if (embedded) {
    window.addEventListener('message', async event => {
      if (event.source !== parent || event.data?.type !== 'opentag-quick' || !event.ports[0] || overlayPort) return;
      const allowed = await chrome.runtime.sendMessage({type:'authorize-quick', token:event.data.token});
      if (!allowed) return;
      overlayPort = event.ports[0];
      overlayPort.onmessage = () => show();
      overlayPort.postMessage('ready');
    });
  } else if (standalone) {
    if (source !== null) window.addEventListener('blur', () => {
      if (!opening) dismiss();
    });
    show();
  } else {
    Store.quickOpacity().then(applyOpacity);
    if (Store.native) chrome.tabs.getCurrent().then(tab => {
      chrome.runtime.onMessage.addListener((message, sender, respond) => {
        if (message?.type !== 'show-quick' || message.tabId !== tab?.id || sender.id !== chrome.runtime.id) return;
        show();
        respond(true);
      });
    });
    document.querySelector('#quick-trigger').onclick = show;
    panel.onclick = event => { if (event.target === panel) dismiss(); };
  }
  return { show, applyOpacity };
})();
