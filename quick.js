const QuickSearch = (() => {
  const embedded = document.body.classList.contains('quick-window');
  if (embedded && window === window.top) return;
  let copyModifier = Store.defaultCopyModifier;
  const isCopyMod = event => event[copyModifier];
  const newTabModifier = (key = copyModifier) => Store.newTabModifier(key);
  if (embedded) document.documentElement.classList.add('quick-embedded');
  let overlayPort;
  const panel = document.createElement(embedded ? 'section' : 'dialog');
  panel.className = 'quick-panel';
  panel.setAttribute('aria-label',t('quickSearchBookmarks'));
  panel.innerHTML = `
    <div class="quick-head">${icon('search',23)}
      <input id="quick-input" type="text" role="combobox" aria-label="${esc(t('quickInputAria'))}" aria-autocomplete="list" aria-expanded="true" aria-controls="quick-list" placeholder="${esc(t('quickInputPlaceholder'))}" autocomplete="off" spellcheck="false">
      ${embedded ? '<button type="button" id="quick-bookmark"></button>' : ''}
      <button type="button" aria-label="${esc(t('quickCloseAria'))}" title="${esc(t('quickCloseAria'))}">Esc</button>
    </div>
    <div id="quick-status" role="status"><span id="quick-status-text"></span><span id="quick-status-hint"></span></div>
    <div id="quick-list" role="listbox" aria-label="${esc(t('quickListAria'))}"></div>
    <div id="quick-toast" role="status" aria-live="polite" hidden></div>`;
  document.body.append(panel);
  const input = panel.querySelector('input');
  const list = panel.querySelector('#quick-list');
  const status = panel.querySelector('#quick-status-text');
  const statusHint = panel.querySelector('#quick-status-hint');
  const toast = panel.querySelector('#quick-toast');
  const closeBtn = panel.querySelector('.quick-head button:last-child');
  const bookmarkBtn = panel.querySelector('#quick-bookmark');

  function applyI18n() {
    if (embedded) I18n.apply();
    panel.setAttribute('aria-label', t('quickSearchBookmarks'));
    input.setAttribute('aria-label', t('quickInputAria'));
    input.setAttribute('placeholder', t('quickInputPlaceholder'));
    closeBtn.setAttribute('aria-label', t('quickCloseAria'));
    closeBtn.setAttribute('title', t('quickCloseAria'));
    if (bookmarkBtn) bookmarkBtn.textContent = t('bookmarkCurrentPage');
    list.setAttribute('aria-label', t('quickListAria'));
    const copyKeyLabel = Store.copyModifiers[copyModifier];
    updateHint();
    panel.dataset.copyLabel = `${copyKeyLabel}↵ ${t('quickCopyAction')}`;
  }
  let items = [];
  let library;
  let pageUrl;
  let openUrls = new Set();
  let results = [];
  let active = -1;
  let opening = false;
  let request = 0;
  applyI18n();

  function appendResults(until) {
    const start = list.children.length;
    const query = input.value;
    const edit = esc(t('quickEditResult'));
    const html = results.slice(start,until).map((item,offset) => {
      const index = start + offset;
      const title = item.title || item.host;
      const tags = Core.previewTags(item.tags, query, 2).map(tag => `<span class="quick-tag">${highlight(tag,query,true)}</span>`).join('');
      const usage = item.lastOpened ? t('quickUsage', { time: new Date(item.lastOpened).toLocaleString(I18n.locale()), count: item.openCount }) : '';
      return `<div class="quick-item" id="quick-${index}" role="option" aria-selected="false" data-index="${index}" title="${esc(item.url)}">
        ${siteIcon(item)}<div class="quick-label"><strong>${highlight(title,query)}</strong>
          ${item.note ? `<span class="quick-note" title="${esc(item.note)}">${highlight(item.note,query)}</span>` : ''}
          <span title="${esc(usage || item.url)}">${highlight(item.host,query)} · ${highlight(item.folder,query)}</span></div>
        ${openUrls.has(item.url) ? `<span class="quick-opened">${esc(t('quickOpened'))}</span>` : ''}
        ${item.star ? icon('star',15) : ''}${tags}
        <button type="button" class="icon-btn quick-edit" tabindex="-1" title="${edit}" aria-label="${edit}">${icon('pencil',16)}</button>
        <span class="quick-enter" data-copy="${esc(panel.dataset.copyLabel)}">↵</span></div>`;
    }).join('');
    list.insertAdjacentHTML('beforeend',html);
  }

  let copyTimer;
  function setCopyMode(enabled) {
    panel.classList.toggle('copy-mode', enabled);
    updateHint();
  }

  function updateHint() {
    const item = results[active];
    const copy = t('quickCopyHint', { key: Store.copyModifiers[copyModifier] });
    if (item && panel.classList.contains('copy-mode')) statusHint.textContent = item.url;
    else if (openUrls.has(item?.url)) statusHint.textContent = `${t('quickSwitchHint', { key: Store.copyModifiers[newTabModifier()] })} · ${copy}`;
    else statusHint.textContent = copy;
  }

  function select(index, scroll = true) {
    if (!results.length || index === active) return;
    list.children[active]?.setAttribute('aria-selected','false');
    active = (index + results.length) % results.length;
    if (active >= list.children.length) appendResults(active + 40);
    const row = list.children[active];
    row.setAttribute('aria-selected','true');
    input.setAttribute('aria-activedescendant',row.id);
    if (scroll) row.scrollIntoView({ block:'nearest', container:'nearest' });
    updateHint();
  }

  function render() {
    const query = input.value.trim().toLowerCase();
    results = Core.search(items,{query, filters:[], sort:'quick'});
    list.replaceChildren();
    input.removeAttribute('aria-activedescendant');
    active = -1;
    if (!results.length) {
      updateHint();
      status.textContent = items.length ? t('quickNoMatch') : t('quickNoBookmarks');
      return;
    }
    status.textContent = query ? t('quickFound', { count: results.length }) : t('quickRecent', { count: results.length });
    appendResults(40);
    list.scrollTop = 0;
    select(0,false);
  }

  function applyOpacity(value) {
    if (embedded) return;
    const pct = Math.min(100, Math.max(40, Math.round(Number(value) || Store.defaultQuickOpacity)));
    const blur = pct < 100 ? Math.round(12 + (100 - pct) * 0.16) : 0;
    const dark = Store.resolveTheme() === 'dark';
    panel.style.setProperty('--quick-bg-alpha', String(pct / 100));
    panel.style.setProperty('--quick-bg-blur', `${blur}px`);
    panel.style.setProperty('--quick-bg-border', pct < 100 ? (dark ? '0.14' : '0.55') : '0');
  }

  async function show() {
    if (panel.open) return;
    const current = ++request;
    opening = false;
    items = [];
    results = [];
    input.value = '';
    if (bookmarkBtn) bookmarkBtn.disabled = true;
    list.replaceChildren();
    status.textContent = t('quickLoading');
    if (!embedded) {
      Store.quickOpacity().then(applyOpacity);
      panel.showModal();
    }
    input.focus({preventScroll:true});
    try {
      const [modifier] = await Promise.all([Store.quickCopyModifier(), Store.language().catch(() => {}), Store.theme().catch(() => {})]);
      if (current !== request) return;
      copyModifier = modifier;
      applyI18n();
      const [data, urls, tabs] = await Promise.all([
        Store.load(),
        Store.native ? chrome.runtime.sendMessage({type:'quick-open-urls'}).catch(() => []) : [],
        embedded ? chrome.tabs.query({active:true, currentWindow:true}) : []
      ]);
      if (current !== request) return;
      openUrls = new Set(urls);
      pageUrl = tabs[0]?.url;
      displayLibrary(data);
    } catch {
      status.textContent = t('quickLoadFailed');
    }
  }

  function displayLibrary(data) {
    library = data;
    items = data.items.filter(item => Core.safeUrl(item.url));
    if (bookmarkBtn) {
      bookmarkBtn.disabled = false;
      const saved = items.find(item => item.url === pageUrl);
      bookmarkBtn.textContent = t(saved ? 'quickEditSaved' : 'bookmarkCurrentPage');
      bookmarkBtn.title = saved ? t('quickSavedAt', {folder:saved.folder}) : '';
    }
    render();
  }

  function showQuickToast(text, failed = false) {
    toast.classList.toggle('error', failed);
    toast.innerHTML = `${failed ? '' : icon('check',14)}<span>${esc(text)}</span>`;
    toast.hidden = false;
    toast.classList.remove('show');
    void toast.offsetWidth;
    toast.classList.add('show');
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      toast.classList.remove('show');
      toast.hidden = true;
    }, 1600);
  }

  function dismiss() {
    request++;
    clearTimeout(copyTimer);
    toast.classList.remove('show');
    toast.hidden = true;
    setCopyMode(false);
    if (embedded) overlayPort?.postMessage('close');
    else panel.close();
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
      panel.append(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      input.focus({preventScroll:true});
      return ok;
    }
  }

  async function copyResult(index) {
    const item = results[index];
    if (!item || opening) return;
    const ok = await copyText(item.url);
    if (!ok) {
      showQuickToast(t('quickCopyFailed'), true);
      return;
    }
    showQuickToast(t('copyDemoBadge'));
  }

  async function activateResult(index, event) {
    if (isCopyMod(event)) return copyResult(index);
    const item = results[index];
    if (!item || opening) return;
    opening = true;
    try {
      if (Store.native) {
        const opened = await chrome.runtime.sendMessage({type:'open-bookmark', id:item.id, url:item.url, forceNew:event[newTabModifier()]});
        if (!opened) throw new Error(t('quickOpenFailed'));
      } else {
        window.open(item.url,'_blank','noopener,noreferrer');
        await Store.recordOpen(item.id).catch(() => console.warn(t('openRecordFailed')));
      }
      dismiss();
    } catch {
      opening = false;
      status.textContent = t('quickOpenFailed');
    }
  }

  input.addEventListener('input',render);
  input.addEventListener('keydown',event => {
    if (event.isComposing || event.keyCode === 229) return;
    if (isCopyMod(event)) setCopyMode(true);
    if (!['ArrowDown','ArrowUp','Enter','Escape','F2'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'F2') {
      if (results[active] && !event.repeat) editQuickBookmark(results[active]);
    } else if (event.key === 'Escape') dismiss();
    else if (event.key === 'Enter') {
      if (!event.repeat) activateResult(active,event);
    } else select(active + (event.key === 'ArrowDown' ? 1 : -1));
  });
  window.addEventListener('keydown', event => {
    if ((embedded || panel.open) && isCopyMod(event)) setCopyMode(true);
  });
  window.addEventListener('keyup', event => {
    if (!isCopyMod(event)) setCopyMode(false);
  });
  window.addEventListener('blur', () => setCopyMode(false));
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
    if (!row) return;
    const index = Number(row.dataset.index);
    if (event.target.closest('.quick-edit')) editQuickBookmark(results[index]);
    else activateResult(index,event);
  });
  closeBtn.onclick = dismiss;
  if (bookmarkBtn) bookmarkBtn.onclick = () => editQuickBookmark();

  async function editQuickBookmark(result) {
    if (opening) return;
    opening = true;
    try {
      const [page, settings] = await Promise.all([
        result || chrome.runtime.sendMessage({type:'quick-page'}), Store.settings()
      ]);
      if (!page) return showQuickToast(t('pageUnavailable'),true);
      const matches = result ? [result] : items.filter(item => item.url === page.url);
      const saved = await quickEditor(page,matches,library,settings || {});
      if (!saved) return;
      if (!result) return dismiss();
      displayLibrary(await Store.load());
      const index = results.findIndex(item => item.id === result.id);
      if (index >= 0) select(index);
      showQuickToast(t('bookmarkUpdated'));
    } catch (error) {
      showQuickToast(error.message,true);
    } finally {
      opening = false;
      input.focus({preventScroll:true});
    }
  }
  if (embedded) {
    window.addEventListener('message', async event => {
      if (event.source !== parent || event.data?.type !== 'opentag-quick' || !event.ports[0] || overlayPort) return;
      const allowed = await chrome.runtime.sendMessage({type:'authorize-quick', token:event.data.token});
      if (!allowed) return;
      overlayPort = event.ports[0];
      // 父页面打开弹窗时，嵌入页要到自己的首帧才可聚焦。
      overlayPort.onmessage = () => requestAnimationFrame(show);
      overlayPort.postMessage('ready');
    });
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
    document.addEventListener('visibilitychange', () => { if (document.hidden && panel.open) dismiss(); });
  }
  return { show, applyOpacity, applyI18n, newTabModifier };
})();

function quickEditor(page, matches, library, config) {
  const dialog = document.createElement('dialog');
  dialog.className = 'quick-editor';
  dialog.setAttribute('aria-labelledby','quick-editor-title');
  document.body.append(dialog);
  const controller = new AbortController();
  const context = page.context;
  function renderEditor(item) {
    const locked = item?.readOnly ? 'disabled' : '';
    const folders = locked ? [option(item.parentId,item.folder)] : library.folders.map(folder => option(folder.id,folder.path,item?.parentId));
    const categories = library.categories.map(name => option(name,I18n.cat(name),item?.category));
    const ai = config.remote && !config.keyUnavailable;
    dialog.innerHTML = `<form>
      <div class="modal-body stack">
        <div class="inline">
          <strong id="quick-editor-title">${esc(t(item ? 'quickEditSaved' : 'bookmarkCurrentPage'))}</strong>
          <span class="muted truncate" title="${esc(page.url)}">${esc(page.url)}</span>
        </div>
        ${matches.length > 1 ? `<label>${esc(t('quickSavedCopies'))}<select class="field" name="copy">${matches.map(entry => option(entry.id,entry.folder + ' · ' + entry.title,item.id)).join('')}</select></label>` : ''}
        ${locked ? `<p class="hint">${esc(t('readOnlyHint'))}</p>` : ''}
        ${input(t('fieldTitle'),'title',item?.title ?? page.title,locked)}
        <div class="stack field-pair">
          <label>${esc(t('browserFolder'))}<select class="field" required name="parentId" ${locked}>${folders.join('')}</select></label>
          <label>${esc(t('category'))}<select class="field" name="category">${option('',t('uncategorized'))}${categories.join('')}</select></label>
        </div>
        ${input(t('tags'),'tags',(item?.tags || []).join(I18n.isEn() ? ', ' : '，'),`placeholder="${esc(t('tagsPlaceholder'))}"`)}
        <label>${esc(t('note'))}<textarea rows="2" class="field" name="note" placeholder="${esc(t('notePlaceholder'))}">${esc(item?.note ?? context?.note)}</textarea></label>
        <div class="inline">
          <button class="tool accent" type="button" id="page-local">${esc(t('pageLocalTags'))}</button>
          ${ai ? `<button class="tool accent" type="button" id="page-ai">${icon('sparkles',15)}${esc(t('pageAiTags'))}</button>` : ''}
        </div>
        ${context?.excerpt ? `<details class="muted"><summary>${esc(t('capturedPage'))}</summary>${esc(context.excerpt)}</details>` : ''}
        <div role="alert"></div>
      </div>
      <div class="modal-foot">
        ${check(t('markStar'),'star',item?.star)}
        <button class="btn secondary" type="button">${esc(t('cancel'))}</button>
        <button class="btn primary" type="submit">${esc(t(item ? 'saveChanges' : 'addBookmark'))}</button>
      </div></form>`;
    const form = dialog.querySelector('form');
    const fields = form.elements;
    if (fields.copy) fields.copy.onchange = () => renderEditor(matches.find(entry => entry.id === fields.copy.value));
    form.querySelector('.secondary').onclick = () => dialog.close();
    const suggest = bindPageSuggestions(form,page,{signal:controller.signal, library, config, id:item?.id});
    const prefill = !item && (config.autoTag || (config.remote ? 'remote' : 'local')) === 'local';
    if (prefill) suggest(false);
    const initialTags = fields.tags.value, initialCategory = fields.category.value;
    form.onsubmit = async event => {
      event.preventDefault();
      setBusy(event.submitter,true);
      try {
        await Store.edit(item, {
          url:page.url, title:fields.title.value.trim() || (item ? '' : Core.host(page.url)), parentId:fields.parentId.value
        }, {
          tags:Core.tags(fields.tags.value), category:fields.category.value, note:fields.note.value.trim(), star:fields.star.checked,
          ...(prefill && initialTags === fields.tags.value && initialCategory === fields.category.value && {autoTagged:true})
        });
        dialog.close('saved');
      } catch (error) {
        form.querySelector('[role=alert]').textContent = error.message;
        setBusy(event.submitter,false);
      }
    };
  }
  renderEditor(matches[0]);
  dialog.showModal();
  return new Promise(resolve => {
    dialog.onclose = () => {
      controller.abort();
      dialog.remove();
      resolve(dialog.returnValue === 'saved');
    };
  });
}
