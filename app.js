const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const action = (name, label, symbol, style = 'btn secondary', value = '') => `<button type="button" class="${style}" data-action="${name}" data-value="${esc(value)}">${symbol ? icon(symbol) : ''}${esc(label)}</button>`;
const small = (name, title, symbol, value = '', extra = '') => `<button type="button" class="icon-btn ${extra}" data-action="${name}" data-value="${esc(value)}" aria-label="${esc(title)}" title="${esc(title)}">${icon(symbol)}</button>`;
const modal = $('#modal');
const popover = $('#popover');
const selected = new Set();
const state = { page: 'all', query: '', filters: [], folderRules: new Map(), includeChildren: true, sort: 'newest', layout: localStorage.getItem('layout') || 'grid', limit: 90 };
const sortKeys = { newest: 'sortNewest', oldest: 'sortOldest', title: 'sortTitle', site: 'sortSite', browser: 'sortBrowser' };
const sortLabel = key => t(sortKeys[key]);
const views = [ ['all','all','bookmark'], ['star','star','star'], ['recent','recent','clock-3'], ['pending','pending','tags'], ['duplicates','duplicates','copy'], ['domains','domains','globe'] ];
const hideWhenEmpty = new Set(['star', 'recent', 'pending', 'duplicates']);
const domainLimits = new Map();
const domainBatch = 24;
let domainCount, domainGroups, domainsByName = false, domainSort = 'newest';
let library, groups, visible, config, refreshTimer, toastTimer, revision = 0;

function notify(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.showPopover();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.hidePopover(), 3400);
}

function report(error) {
  const target = modal.open && $('#error');
  if (target) target.textContent = error.message;
  else notify(error.message);
}

function buildGroups() {
  const items = library.items;
  domainCount = new Set(items.map(item => item.host)).size;
  groups = {
    all: items,
    domains: items,
    star: items.filter(item => item.star),
    recent: items.filter(item => item.dateAdded > Date.now() - 7 * 86400000),
    pending: items.filter(item => !item.tags.length),
    duplicates: Core.duplicates(items).flat(),
    other: items.filter(item => !item.category)
  };
  for (const category of library.categories) groups['cat:' + category] = items.filter(item => item.category === category);
  if (!groups[state.page] || (hideWhenEmpty.has(state.page) && !groups[state.page].length)) state.page = 'all';
}

function renderNav() {
  function navRow(key, title, symbol, color = '') {
    return `<button class="nav-item" data-action="page" data-value="${esc(key)}">
      <span class="${color}">${icon(symbol,19)}</span><span class="truncate">${esc(title)}</span><span class="count">${key === 'domains' ? domainCount : groups[key].length}</span></button>`;
  }
  const visibleViews = views.filter(([key]) => !hideWhenEmpty.has(key) || groups[key].length > 0);
  $('#nav').innerHTML = visibleViews.map(([key, labelKey, symbol]) => navRow(key, t(labelKey), symbol)).join('') + `
    <div class="section-title">${esc(t('myCategories'))}${small('category',t('newCategory'),'plus')}</div>` +
    library.categories.map((name, index) => navRow('cat:' + name, I18n.cat(name), 'folder', 'folder color' + index % 6)).join('') +
    navRow('other',t('uncategorized'),'folder','folder gray');
  $('#management').innerHTML = action('tabs',t('tabManager'),'panels-top-left','nav-item') +
    `<button class="nav-item" data-action="bin">${icon('trash-2')}${esc(t('recycleBin'))}<span class="count">${library.bin.length || ''}</span></button>`;
  const paused = config?.autoTag === 'remote' && !config.autoApproved;
  $('#ai-mode').textContent = config?.keyUnavailable ? t('modeKeyMissing') : paused ? t('modeNeedApprove') : config?.remote ? t('modeRemote') : t('modeLocal');
}

const labelCounts = Core.labelCounts;

function chip(tag, index, removable = false) {
  const palettes = [['开发','前端','摄影','编程'],['开源','UI/UX','笔记','CSS','大语言模型'],['AI','灵感','知识管理','框架'],['设计','音乐'],['效率','助手','项目管理'],['协作','部署','社区','代码托管','素材']];
  const tone = palettes.findIndex(set => set.includes(tag));
  return `<button class="chip tone${tone < 0 ? index % 6 : tone}" data-action="tag" title="${esc(tag)}" data-value="${esc(tag)}"><span class="truncate">${removable ? esc(tag) : highlight(tag,state.query,true)}</span>${removable ? icon('x',13) : ''}</button>`;
}

function selectedLocations() {
  if (!state.folderRules.size) return [];
  const paths = new Map(library.locations.map(folder => [folder.id, folder.path]));
  return [...state.folderRules].map(([id, included]) => {
    const path = paths.get(id) || t('removedFolder');
    if (!included) return {id, name: t('excludeFolder', { path })};
    return {id, name: state.includeChildren ? path : t('directOnly', { path })};
  });
}

function folderLine(item, query = '') {
  return `<div class="folder-line" title="${esc(item.folder)}">${icon('folder',15)}<span>${highlight(item.folder,query)}</span></div>`;
}

function card(item) {
  const title = item.title || item.host || item.url;
  const checked = selected.has(item.id);
  const address = Core.safeUrl(item.url) ? `href="${esc(item.url)}" target="_blank" rel="noreferrer"` : `data-action="edit" data-value="${esc(item.id)}"`;
  const note = item.note || (item.category ? I18n.cat(item.category) : '') || item.url;
  const labels = Core.previewTags(item.tags, state.query, 3).map((tag, index) => chip(tag, index)).join('');
  return `<article class="card ${checked ? 'chosen' : ''}" data-id="${esc(item.id)}">
    <div class="card-heading">
      <div class="card-top">
        <label class="site">${siteIcon(item)}<input type="checkbox" class="pick" ${checked ? 'checked' : ''} aria-label="${esc(t('selectBookmarkAria', { title }))}"></label>
        <div class="identity"><a class="truncate" title="${esc(title)}" ${address}>${highlight(title,state.query)}</a><div class="domain truncate" title="${esc(item.url)}">${highlight(item.host || item.url,state.query)}</div></div>
      </div>
      ${folderLine(item,state.query)}
    </div>
    ${small('star',item.star ? t('unstar') : t('addStar'),'star',item.id,item.star ? 'starred' : 'star')}
    <p class="note" title="${esc(note)}">${highlight(note,state.query)}</p>
    <div class="chips">${labels || action('edit',t('pending'),'', 'chip untagged',item.id)}${item.tags.length > 3 ? action('edit','+' + (item.tags.length - 3),'','chip',item.id) : ''}</div>
    ${small('menu',t('moreActions'),'ellipsis',item.id,'dots')}
  </article>`;
}

function groupDomains(items) {
  const grouped = new Map();
  for (const item of items) {
    if (!grouped.has(item.host)) grouped.set(item.host, []);
    grouped.get(item.host).push(item);
  }
  return grouped;
}

function domainCards(host, limit) {
  const items = domainGroups.get(host);
  const more = items.length > limit ? action('moreDomain',t('loadMoreDomain', { count: items.length - limit }),'chevron-down','tool domain-more',host) : '';
  return items.slice(0,limit).map(card).join('') + more;
}

function renderDomains() {
  const entries = [...domainGroups];
  entries.sort(([left, first], [right, second]) => {
    if (!domainsByName && first.length !== second.length) return second.length - first.length;
    return left.localeCompare(right);
  });
  return entries.slice(0,state.limit).map(([host, items], index) => {
    const name = host || t('noDomain');
    const limit = domainLimits.get(host) ?? (entries.length === 1 ? domainBatch : 0);
    const preview = items.slice(0,3).map(item => item.title || item.url).join(' · ');
    return `<section class="domain-group">
      <div class="domain-head">
        <input type="checkbox" class="domain-pick" data-domain="${esc(host)}" aria-label="${esc(t('selectDomainAria', { name, count: items.length }))}">
        <button class="domain-toggle" data-action="toggleDomain" data-value="${esc(host)}" aria-expanded="${!!limit}" aria-controls="domain-${index}">
          ${host ? siteIcon(items[0]) : icon('globe',24)}<strong title="${esc(name)}">${highlight(name,state.query)}</strong>
          <span class="domain-count">${esc(t('bookmarkCount', { count: items.length }))}</span>
          <span class="domain-preview truncate">${highlight(preview,state.query)}</span>
          <span class="domain-selected"></span>${icon('chevron-down',17)}
        </button>
      </div>
      <div class="domain-cards" id="domain-${index}" ${limit ? '' : 'hidden'}>${limit ? domainCards(host,limit) : ''}</div>
    </section>`;
  }).join('');
}

function updateDomainSelection() {
  for (const box of $$('.domain-pick')) {
    const items = domainGroups.get(box.dataset.domain);
    const count = items.filter(item => selected.has(item.id)).length;
    box.checked = count === items.length;
    box.indeterminate = count > 0 && !box.checked;
    box.parentElement.querySelector('.domain-selected').textContent = count ? t('selectedShort', { count }) : '';
  }
}

function updateLayout() {
  $('#cards').className = state.layout + (selected.size ? ' picking' : '');
  for (const button of $$('.switch button')) {
    const active = button.dataset.value === state.layout;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
}

// 只在主动切换视图时过渡首屏，逐字搜索和后台刷新不重播。
function revealCards(container = $('#cards')) {
  if (reducedMotion.matches) return;
  const easing = getComputedStyle(container).getPropertyValue('--ease-glide');
  const count = Math.min(container.childElementCount,12);
  for (let i = 0; i < count; i++) {
    const card = container.children[i];
    card.animate([{opacity:.48,translate:'0 7px'},{}], {duration:220,delay:i * 9,easing,fill:'backwards'});
  }
}

function renderTools() {
  const count = selected.size;
  $('#all').checked = !!count && count === visible.length;
  $('#all').indeterminate = !!count && count < visible.length;
  $('#all').disabled = !visible.length;
  $('#all').title = t('selectAllTitle', { count: visible.length });
  $('.select-all span').textContent = count ? t('selectedCount', { count }) : t('selectAll');
  const markdown = visible.length ? action('markdown',t('exportMarkdown'),'download','tool') : '';
  if (count) {
    $('#tools').innerHTML = action('ai',t('tag'),'sparkles','tool accent') + action('batch',t('batchEdit'),'pencil','tool') + markdown + action('delete',t('delete'),'trash-2','tool danger') + action('cancel',t('cancelSelect'),'','tool');
  } else {
    $('#tools').innerHTML = markdown + (state.page === 'duplicates' ? action('redundant',t('keepOneSelectRest'),'','tool accent') : '') +
      (domainGroups ? `<button class="tool" data-action="domainOrder" title="${esc(domainsByName ? t('domainOrderByCountTitle') : t('domainOrderByNameTitle'))}">${icon('arrow-down-wide-narrow',17)}${esc(domainsByName ? t('domainAZ') : t('domainByCount'))}</button>` : '') +
      `<button class="tool ${state.folderRules.size ? 'accent' : ''}" data-action="location">${icon('folder',16)}${esc(t('bookmarkLocation'))}${icon('chevron-down',14)}</button>
       <button class="tool" data-action="filter">${icon('sliders-horizontal',16)}${esc(t('tagFilter'))}${icon('chevron-down',14)}</button>
       <button class="tool" data-action="sort">${domainGroups ? esc(t('groupSortPrefix') + sortLabel(domainSort)) : icon('arrow-down-wide-narrow',17) + esc(sortLabel(state.sort))}${icon('chevron-down',14)}</button>
       <div class="switch">${small('layout',t('cardView'),'layout-grid','grid')}${small('layout',t('listView'),'list','list')}</div>`;
  }
  updateLayout();
}

function render() {
  for (const button of $$('#nav [data-action=page]')) {
    const active = button.dataset.value === state.page;
    button.classList.toggle('active',active);
    if (active) button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  }
  const byDomain = state.page === 'domains';
  visible = Core.search(groups[state.page], byDomain ? {...state, sort:domainSort} : state);
  domainGroups = byDomain ? groupDomains(visible) : null;
  const shown = new Set(visible.map(item => item.id));
  for (const id of selected) if (!shown.has(id)) selected.delete(id);
  const viewEntry = views.find(view => view[0] === state.page);
  const name = viewEntry ? t(viewEntry[1]) : (state.page === 'other' ? t('uncategorized') : I18n.cat(state.page.slice(4)));
  $('#title').textContent = name;
  const pending = visible.filter(item => !item.tags.length).length;
  const sub = {recent:t('summaryRecent'), duplicates:t('summaryDuplicates'), pending:t('summaryPending')}[state.page] || t('summaryPendingCount', { count: pending });
  const count = domainGroups ? t('summaryGroups', { count: domainGroups.size }) : '';
  $('#summary').innerHTML = t('summaryLine', { groups: count, total: visible.length, sub });
  const locationChips = selectedLocations().map(({id, name}) => `<button class="chip tone0" data-action="clearLocation" data-value="${esc(id)}" title="${esc(t('removeLocationFilter', { name }))}">${icon('folder',14)}<span class="truncate">${esc(name)}</span>${icon('x',13)}</button>`).join('');
  $('#filters').innerHTML = locationChips + state.filters.map((tag, index) => chip(tag, index, true)).join('');
  renderTools();
  const filtering = state.query || state.filters.length || state.folderRules.size;
  const cards = domainGroups ? renderDomains() : visible.slice(0, state.limit).map(card).join('');
  $('#cards').innerHTML = cards || `<div class="empty">${icon('inbox',38)}<h3>${esc(filtering ? t('emptyMatch') : t('emptyHere'))}</h3>${filtering ? action('clear',t('clearFilters')) : action('add',t('addBookmark'),'plus')}</div>`;
  if (domainGroups) updateDomainSelection();
  const remaining = (domainGroups?.size ?? visible.length) - state.limit;
  $('#more').innerHTML = remaining > 0 ? action('more', domainGroups ? t('loadMoreGroups', { count: remaining }) : t('loadMore', { count: remaining })) : '';
}

async function refresh() {
  const request = ++revision;
  const [data, settings] = await Promise.all([Store.load(), Store.settings()]);
  if (revision !== request) return;
  library = data;
  config = settings || {remote:false, endpoint:'', model:'', key:''};
  buildGroups();
  renderNav();
  render();
}

function resetFilters() {
  state.limit = 90;
  domainLimits.clear();
  selected.clear();
  state.query = $('#search').value = '';
  state.filters = [];
  state.folderRules.clear();
  state.includeChildren = true;
}

function popup(anchor, html) {
  popover.innerHTML = html;
  popover.hidden = false;
  const rect = anchor.getBoundingClientRect();
  popover.style.left = Math.max(8, Math.min(innerWidth - popover.offsetWidth - 8, rect.right - popover.offsetWidth)) + 'px';
  const below = rect.bottom + popover.offsetHeight + 12 < innerHeight;
  popover.style.top = Math.max(8, below ? rect.bottom + 5 : rect.top - popover.offsetHeight - 5) + 'px';
  popover.style.transformOrigin = below ? 'right top' : 'right bottom';
}

function itemMenu(button, item) {
  popup(button, action('edit',t('editBookmark'),'pencil','option',item.id) + action('copy',t('copyUrl'),'link-2','option',item.id) +
    action('ai',t('smartTag'),'sparkles','option',item.id) + (item.readOnly ? '' : action('delete',t('deleteBookmark'),'trash-2','option danger',item.id)));
}

function checkSelection() {
  $$('.pick').forEach(input => {
    const row = input.closest('article');
    input.checked = selected.has(row.dataset.id);
    row.classList.toggle('chosen', input.checked);
  });
  if (domainGroups) updateDomainSelection();
  renderTools();
}

const actions = {
  home: () => location.assign('index.html'),
  sidebar: () => document.body.classList.toggle('expanded'),
  page(value) {
    state.page = value;
    document.body.classList.remove('expanded');
    actions.clear();
    revealCards();
  },
  clear() { resetFilters(); render(); window.scrollTo(0,0); },
  clearLocation(id) {
    clearLocationBranch(id);
    applyLocations();
  },
  tag(value) {
    state.filters = state.filters.includes(value) ? state.filters.filter(tag => tag !== value) : [...state.filters, value];
    selected.clear();
    state.limit = 90;
    render();
    window.scrollTo(0,0);
  },
  layout(value) {
    if (value === state.layout) return;
    state.layout = value;
    localStorage.setItem('layout',value);
    updateLayout();
    revealCards();
  },
  sort(value, button) {
    const current = domainGroups ? domainSort : state.sort;
    const options = Object.keys(sortKeys).filter(key => !domainGroups || key !== 'site');
    popup(button, options.map(key => action('order', sortLabel(key), key === current ? 'check' : '', 'option', key)).join(''));
  },
  order(value) {
    if (domainGroups) domainSort = value;
    else state.sort = value;
    render();
    revealCards();
  },
  domainOrder() { domainsByName = !domainsByName; render(); revealCards(); },
  toggleDomain(host, button) {
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    const limit = panel.hidden ? domainBatch : 0;
    domainLimits.set(host,limit);
    button.setAttribute('aria-expanded',String(!!limit));
    panel.hidden = !limit;
    panel.innerHTML = limit ? domainCards(host,limit) : '';
    if (limit) revealCards(panel);
  },
  moreDomain(host, button) {
    const panel = button.parentElement;
    const limit = (domainLimits.get(host) || domainBatch) + domainBatch;
    domainLimits.set(host,limit);
    panel.innerHTML = domainCards(host,limit);
  },
  more() { state.limit += 90; render(); },
  cancel() { selected.clear(); checkSelection(); },
  redundant() {
    for (const group of Core.duplicates(visible)) {
      const keep = group.find(item => item.readOnly) || group.find(item => item.star) || group[0];
      for (const item of group) if (item !== keep && !item.readOnly) selected.add(item.id);
    }
    if (!selected.size) notify(t('noDuplicatesSelectable'));
    checkSelection();
  },
  menu(value, button, item) { itemMenu(button, item); },
  async star(value, button, item) {
    button.disabled = true;
    try {
      await Store.change(data => Store.patch(data,value,{star: !item.star}));
      await refresh();
      $(`[data-action=star][data-value="${CSS.escape(value)}"]`)?.classList.add('star-changed');
    } finally { button.disabled = false; }
  },
  async copy(value, button, item) { await navigator.clipboard.writeText(item.url); notify(t('urlCopied')); }
};

document.addEventListener('click', async event => {
  const button = event.target.closest('[data-action]');
  const same = !popover.hidden && popover.anchor === button;
  popover.hidden = true;
  if (!button || same || button.disabled) return;
  const {action: name, value = ''} = button.dataset;
  popover.anchor = button;
  try { await actions[name](value, button, library?.items.find(item => item.id === value)); }
  catch (error) { report(error); }
});

$('#all').onchange = event => {
  selected.clear();
  if (event.target.checked) visible.forEach(item => selected.add(item.id));
  checkSelection();
};
function trackBookmarkLink(event) {
  if (event.defaultPrevented || (event.type === 'auxclick' ? event.button !== 1 : event.button !== 0)) return;
  const link = event.target.closest('.identity a[href]');
  if (link) Store.recordOpen(link.closest('article').dataset.id).catch(() => notify(t('openRecordFailed')));
}
$('#cards').addEventListener('click', trackBookmarkLink);
$('#cards').addEventListener('auxclick', trackBookmarkLink);
$('#cards').onchange = event => {
  if (event.target.matches('.domain-pick')) {
    for (const item of domainGroups.get(event.target.dataset.domain)) {
      if (event.target.checked) selected.add(item.id);
      else selected.delete(item.id);
    }
    checkSelection();
    return;
  }
  const id = event.target.closest('article').dataset.id;
  if (event.target.checked) selected.add(id);
  else selected.delete(id);
  checkSelection();
};
$('#search').oninput = event => {
  state.query = event.target.value;
  selected.clear();
  state.limit = 90;
  render();
  window.scrollTo(0,0);
};
document.addEventListener('keydown', event => {
  if (document.querySelector('dialog[open]')) return;
  if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    $('#search').focus(); $('#search').select();
  }
  if (event.key === 'Escape') {
    popover.hidden = true;
    document.body.classList.remove('expanded');
    actions.cancel();
  }
});
window.addEventListener('scroll', () => { popover.hidden = true; });
window.addEventListener('resize', () => { popover.hidden = true; });

function syncThemeButtons() {
  for (const choice of $$('#theme-options button')) {
    const active = choice.dataset.theme === Store.themePref();
    choice.classList.toggle('active', active);
    choice.setAttribute('aria-pressed', String(active));
  }
}

function applyLanguage() {
  I18n.apply();
  modal.dispatchEvent(new Event('languagechange'));
  if (typeof QuickSearch !== 'undefined' && QuickSearch.applyI18n) QuickSearch.applyI18n();
  if (typeof ShortcutSettings !== 'undefined' && ShortcutSettings.refresh) ShortcutSettings.refresh();
  if (library) { renderNav(); render(); }
}

I18n.apply();
$('#app-version').textContent = `v${Store.version}`;
$$('[data-icon]').forEach(span => { span.innerHTML = icon(span.dataset.icon,19); });
Store.theme().catch(() => {});
Store.language().then(applyLanguage).catch(() => {});
Store.watchInterface(syncThemeButtons,applyLanguage);
window.addEventListener('storage', ({key,newValue}) => {
  if (key !== 'layout') return;
  state.layout = newValue === 'list' ? 'list' : 'grid';
  updateLayout();
});
Store.watch(() => {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => refresh().catch(report), 200);
});
const pageReady = new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve));
Promise.all([refresh(), pageReady]).then(() => {
  if (location.hash !== '#ai') return;
  history.replaceState(null, '', location.pathname + location.search);
  actions.ai();
}).catch(report);
