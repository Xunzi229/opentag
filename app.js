const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const action = (name, label, symbol, style = 'btn secondary', value = '') => `<button type="button" class="${style}" data-action="${name}" data-value="${esc(value)}">${symbol ? icon(symbol) : ''}${esc(label)}</button>`;
const small = (name, title, symbol, value = '', extra = '') => `<button type="button" class="icon-btn ${extra}" data-action="${name}" data-value="${esc(value)}" aria-label="${esc(title)}" title="${esc(title)}">${icon(symbol)}</button>`;
const modal = $('#modal');
const popover = $('#popover');
const selected = new Set();
const state = { page: 'all', query: '', filters: [], folderId: '', includeChildren: true, sort: 'newest', layout: localStorage.getItem('layout') || 'grid', limit: 90 };
const sorts = { newest: '最近添加', oldest: '最早添加', title: '标题排序', site: '网站域名', browser: '浏览器原顺序' };
const views = [ ['all','全部书签','bookmark'], ['star','星标书签','star'], ['recent','最近添加','clock-3'], ['pending','待打标','tags'], ['duplicates','重复书签','copy'] ];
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
  groups = {
    all: items,
    star: items.filter(item => item.star),
    recent: items.filter(item => item.dateAdded > Date.now() - 7 * 86400000),
    pending: items.filter(item => !item.tags.length),
    duplicates: Core.duplicates(items).flat(),
    other: items.filter(item => !item.category)
  };
  for (const category of library.categories) groups['cat:' + category] = items.filter(item => item.category === category);
  if (!groups[state.page]) state.page = 'all';
}

function renderNav() {
  function navRow(key, title, symbol, color = '') {
    const current = state.page === key;
    return `<button class="nav-item ${current ? 'active' : ''}" data-action="page" data-value="${esc(key)}" ${current ? 'aria-current="page"' : ''}>
      <span class="${color}">${icon(symbol,19)}</span><span class="truncate">${esc(title)}</span><span class="count">${groups[key].length}</span></button>`;
  }
  $('#nav').innerHTML = views.map(view => navRow(...view)).join('') + `
    <div class="section-title">我的分类${small('category','新建分类','plus')}</div>` +
    library.categories.map((name, index) => navRow('cat:' + name, name, 'folder', 'folder color' + index % 6)).join('') +
    navRow('other','未分类','folder','folder gray');
  $('#management').innerHTML = action('tabs','标签页管理','panels-top-left','nav-item') +
    `<button class="nav-item" data-action="bin">${icon('trash-2')}回收站<span class="count">${library.bin.length || ''}</span></button>`;
  $('#ai-mode').textContent = config?.remote ? '模型模式' : '本地模式';
}

const labelCounts = Core.labelCounts;

function chip(tag, index, removable = false) {
  const palettes = [['开发','前端','摄影','编程'],['开源','UI/UX','笔记','CSS','大语言模型'],['AI','灵感','知识管理','框架'],['设计','音乐'],['效率','助手','项目管理'],['协作','部署','社区','代码托管','素材']];
  const tone = palettes.findIndex(set => set.includes(tag));
  return `<button class="chip tone${tone < 0 ? index % 6 : tone}" data-action="tag" title="${esc(tag)}" data-value="${esc(tag)}"><span class="truncate">${esc(tag)}</span>${removable ? icon('x',13) : ''}</button>`;
}

function locationName() {
  const path = library.locations.find(folder => folder.id === state.folderId)?.path || '原文件夹已移除';
  return state.includeChildren ? path : `${path}（仅本层）`;
}

function folderLine(item) {
  return `<div class="folder-line" title="${esc(item.folder)}">${icon('folder',14)}<span class="truncate">${esc(item.folder)}</span></div>`;
}

function card(item) {
  const title = item.title || item.host || item.url;
  const checked = selected.has(item.id);
  const address = Core.safeUrl(item.url) ? `href="${esc(item.url)}" target="_blank" rel="noreferrer"` : `data-action="edit" data-value="${esc(item.id)}"`;
  const showPath = state.folderId || state.sort === 'browser';
  const note = item.note || [!showPath && item.folder, item.category].filter(Boolean).join(' · ') || item.url;
  const labels = Core.previewTags(item.tags, state.query, 3).map((tag, index) => chip(tag, index)).join('');
  return `<article class="card ${checked ? 'chosen' : ''}" data-id="${esc(item.id)}">
    <div class="card-top">
      <label class="site">${siteIcon(item)}<input type="checkbox" class="pick" ${checked ? 'checked' : ''} aria-label="选择 ${esc(title)}"></label>
      <div class="identity"><a class="truncate" title="${esc(title)}" ${address}>${esc(title)}</a><div class="domain truncate" title="${esc(item.url)}">${esc(item.host || item.url)}</div>${showPath ? folderLine(item) : ''}</div>
    </div>
    ${small('star',item.star ? '取消星标' : '添加星标','star',item.id,item.star ? 'starred' : 'star')}
    <p class="note" title="${esc(note)}">${esc(note)}</p>
    <div class="chips">${labels || action('edit','待打标','', 'chip untagged',item.id)}${item.tags.length > 3 ? action('edit','+' + (item.tags.length - 3),'','chip',item.id) : ''}</div>
    ${small('menu','更多操作','ellipsis',item.id,'dots')}
  </article>`;
}

function renderTools() {
  const count = selected.size;
  $('#all').checked = !!count && count === visible.length;
  $('#all').indeterminate = !!count && count < visible.length;
  $('#all').disabled = !visible.length;
  $('#all').title = `选择当前筛选结果中的全部 ${visible.length} 个书签，包括尚未加载的书签`;
  $('.select-all span').textContent = count ? `已选 ${count} 项` : '全选';
  $('#cards').className = state.layout + (count ? ' picking' : '');
  if (count) {
    $('#tools').innerHTML = action('ai','打标','sparkles','tool accent') + action('batch','批量编辑','pencil','tool') + action('delete','删除','trash-2','tool danger') + action('cancel','取消选择','','tool');
  } else {
    $('#tools').innerHTML = (state.page === 'duplicates' ? action('redundant','保留每组一项，选中其余','','tool accent') : '') +
      `<button class="tool ${state.folderId ? 'accent' : ''}" data-action="location">${icon('folder',16)}书签位置${icon('chevron-down',14)}</button>
       <button class="tool" data-action="filter">${icon('sliders-horizontal',16)}标签筛选${icon('chevron-down',14)}</button>
       <button class="tool" data-action="sort">${icon('arrow-down-wide-narrow',17)}${sorts[state.sort]}${icon('chevron-down',14)}</button>
       <div class="switch">${small('layout','卡片视图','layout-grid','grid',state.layout === 'grid' ? 'active' : '')}${small('layout','列表视图','list','list',state.layout === 'list' ? 'active' : '')}</div>`;
  }
}

function render() {
  renderNav();
  visible = Core.search(groups[state.page], state);
  const shown = new Set(visible.map(item => item.id));
  for (const id of selected) if (!shown.has(id)) selected.delete(id);
  const name = views.find(view => view[0] === state.page)?.[1] || (state.page === 'other' ? '未分类' : state.page.slice(4));
  $('#title').textContent = name;
  const pending = visible.filter(item => !item.tags.length).length;
  const sub = {recent:'最近 7 天', duplicates:'已忽略常见跟踪参数', pending:'尚未添加标签'}[state.page] || `<b>${pending}</b> 个待打标`;
  $('#summary').innerHTML = `共 <b>${visible.length}</b> 个书签 <i>·</i> ${sub}`;
  const locationChip = state.folderId ? `<button class="chip tone0" data-action="clearLocation" title="清除位置筛选">${icon('folder',14)}<span class="truncate">${esc(locationName())}</span>${icon('x',13)}</button>` : '';
  $('#filters').innerHTML = locationChip + state.filters.map((tag, index) => chip(tag, index, true)).join('');
  renderTools();
  const filtering = state.query || state.filters.length || state.folderId;
  $('#cards').innerHTML = visible.slice(0, state.limit).map(card).join('') || `<div class="empty">${icon('inbox',38)}<h3>${filtering ? '没有匹配的书签' : '这里还没有书签'}</h3>${filtering ? action('clear','清除搜索和筛选') : action('add','添加书签','plus')}</div>`;
  $('#more').innerHTML = visible.length > state.limit ? action('more','加载更多 · 剩余 ' + (visible.length - state.limit)) : '';
}

async function refresh() {
  const request = ++revision;
  const [data, settings] = await Promise.all([Store.load(), Store.settings()]);
  if (revision !== request) return;
  library = data;
  config = settings || {remote:false, endpoint:'', model:'', key:''};
  buildGroups();
  render();
}

function resetFilters() {
  state.limit = 90;
  selected.clear();
  state.query = $('#search').value = '';
  state.filters = [];
  state.folderId = '';
  state.includeChildren = true;
}

function popup(anchor, html) {
  popover.innerHTML = html;
  popover.hidden = false;
  const rect = anchor.getBoundingClientRect();
  popover.style.left = Math.max(8, Math.min(innerWidth - popover.offsetWidth - 8, rect.right - popover.offsetWidth)) + 'px';
  popover.style.top = Math.max(8, rect.bottom + popover.offsetHeight + 12 < innerHeight ? rect.bottom + 5 : rect.top - popover.offsetHeight - 5) + 'px';
}

function itemMenu(button, item) {
  popup(button, action('edit','编辑书签','pencil','option',item.id) + action('copy','复制网址','link-2','option',item.id) +
    action('ai','智能打标','sparkles','option',item.id) + (item.readOnly ? '' : action('delete','删除书签','trash-2','option danger',item.id)));
}

function checkSelection() {
  $$('.pick').forEach(input => {
    const row = input.closest('article');
    input.checked = selected.has(row.dataset.id);
    row.classList.toggle('chosen', input.checked);
  });
  renderTools();
}

const actions = {
  home: () => actions.page('all'),
  sidebar: () => document.body.classList.toggle('expanded'),
  page(value) {
    state.page = value;
    document.body.classList.remove('expanded');
    actions.clear();
  },
  clear() { resetFilters(); render(); window.scrollTo(0,0); },
  clearLocation() { setLocation(''); },
  tag(value) {
    state.filters = state.filters.includes(value) ? state.filters.filter(tag => tag !== value) : [...state.filters, value];
    selected.clear();
    state.limit = 90;
    render();
    window.scrollTo(0,0);
  },
  layout(value) { state.layout = value; localStorage.setItem('layout',value); renderTools(); },
  sort(value, button) { popup(button, Object.entries(sorts).map(([key, name]) => action('order',name, key === state.sort ? 'check' : '', 'option',key)).join('')); },
  order(value) { state.sort = value; render(); },
  more() { state.limit += 90; render(); },
  cancel() { selected.clear(); checkSelection(); },
  redundant() {
    for (const group of Core.duplicates(visible)) {
      const keep = group.find(item => item.readOnly) || group.find(item => item.star) || group[0];
      for (const item of group) if (item !== keep && !item.readOnly) selected.add(item.id);
    }
    if (!selected.size) notify('当前结果中没有可选择的重复项');
    checkSelection();
  },
  menu(value, button, item) { itemMenu(button, item); },
  async star(value, button, item) {
    await Store.change(data => Store.patch(data,value,{star: !item.star}));
    await refresh();
  },
  async copy(value, button, item) { await navigator.clipboard.writeText(item.url); notify('网址已复制'); }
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
  if (link) Store.recordOpen(link.closest('article').dataset.id).catch(() => notify('未能保存书签打开记录'));
}
$('#cards').addEventListener('click', trackBookmarkLink);
$('#cards').addEventListener('auxclick', trackBookmarkLink);
$('#cards').onchange = event => {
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
$$('[data-icon]').forEach(span => { span.innerHTML = icon(span.dataset.icon,19); });
Store.watch(() => {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => refresh().catch(report), 200);
});
refresh().catch(report);
