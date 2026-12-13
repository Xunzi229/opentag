const input = (label, name, value = '', attrs = '') => `<label>${label}<input class="field" name="${name}" value="${esc(value)}" ${attrs}></label>`;
const option = (value, label, current) => `<option value="${esc(value)}" ${value === current ? 'selected' : ''}>${esc(label)}</option>`;
const categories = (current = '', batch = false) => `<select name="category" class="field">${batch ? option('','保持不变','') : ''}${option(batch ? 'clear' : '','未分类',current)}${library.categories.map(name => option(batch ? 'cat:' + name : name,name,current)).join('')}</select>`;
const check = (label, name, checked = false, value = 'on') => `<label class="inline"><input type="checkbox" name="${name}" value="${esc(value)}" ${checked ? 'checked' : ''}>${esc(label)}</label>`;
const selectedItems = () => visible.filter(item => selected.has(item.id));
const details = item => `<div class="grow"><strong class="truncate">${esc(item.title || item.url)}</strong><div class="muted truncate">${esc(item.host || item.url)}</div>${item.folder ? folderLine(item) : ''}</div>`;
let controller;

function show(title, body, { submit, label = '保存', extra = '', danger = false, wide = false, cancel = '取消' } = {}) {
  controller?.abort();
  controller = new AbortController();
  modal.className = wide ? 'wide' : '';
  modal.innerHTML = `<form>
    <div class="modal-body stack">${body}</div><div id="error" role="alert"></div>
    ${submit || extra ? `<div class="modal-foot">${extra}${action('close',cancel)}${submit ? `<button class="btn ${danger ? 'destructive' : 'primary'}" type="submit">${esc(label)}</button>` : ''}</div>` : ''}</form>`;
  modal.setAttribute('aria-label',title);
  if (!modal.open) modal.showModal();
  const form = modal.querySelector('form');
  const signal = controller.signal;
  if (!submit && !extra) {
    modal.addEventListener('click', event => {
      if (event.target === modal) modal.close();
    }, {signal});
  }
  form.onsubmit = async event => {
    event.preventDefault();
    if (!submit || form.busy) return;
    form.busy = true;
    $('#error').textContent = '';
    const fields = new FormData(form);
    const send = form.querySelector('[type=submit]');
    setBusy(send,true);
    try { await submit(Object.fromEntries(fields), fields, signal); }
    catch (error) { if (!signal.aborted) report(error); }
    finally { form.busy = false; setBusy(send,false); }
  };
  return form;
}

modal.addEventListener('close', () => {
  if (modal.open) return;
  controller?.abort();
  modal.replaceChildren();
});

async function done(message, clear = false) {
  modal.close();
  selected.clear();
  if (clear) { state.page = 'all'; resetFilters(); }
  await refresh();
  notify(message);
}

function editBookmark(item, source = item) {
  const initial = state.page.startsWith('cat:') ? state.page.slice(4) : '';
  const locked = item?.readOnly ? 'disabled' : '';
  const folderList = library.folders.map(folder => option(folder.id,folder.path,item?.parentId)).join('');
  const form = show(item ? '编辑书签' : '添加书签', `
    ${locked ? '<p class="hint">这是受管理的书签，只能修改本地分类、标签和备注。</p>' : ''}
    ${input('网址','url',source?.url,`required type="url" placeholder="https://example.com" ${locked}`)}
    ${input('标题','title',source?.title,`placeholder="不填则使用网站域名" ${locked}`)}
    <label>浏览器文件夹<select class="field" required name="parentId" ${locked}>${folderList}</select></label>
    <label>分类${categories(item?.category ?? initial)}</label>
    ${input('标签','tags',(item?.tags || state.filters).join('，'),'placeholder="多个标签用逗号分隔"')}
    <label>备注<textarea rows="2" class="field" name="note" placeholder="记录这个网站的用途…">${esc(item?.note)}</textarea></label>
    ${check('标为星标书签','star',item?.star)}`, {
    label: item ? '保存修改' : '添加书签',
    async submit(values) {
      const url = values.url?.trim() || item?.url;
      if (!Core.safeUrl(url) && item?.url !== url) throw new Error('请输入有效的 HTTP 或 HTTPS 网址');
      const title = values.title?.trim() || (item ? '' : Core.host(url));
      const tags = Core.tags(values.tags);
      await Store.edit(item, { title, url, parentId: values.parentId }, {
        note: values.note.trim(), tags, category: values.category, star: !!values.star
      });
      const automatic = Store.native && !item && !tags.length && config.autoTag !== 'off' &&
        (config.autoTag !== 'remote' || (config.autoApproved && !config.keyUnavailable));
      await done(item ? '书签已更新' : automatic ? '已添加书签，将在后台自动打标' : '已添加书签', !item);
    }
  });
  if (!locked) form.elements.url.focus();
}

function batchEdit() {
  const items = selectedItems();
  show(`批量编辑 ${items.length} 个书签`, `
    <label>分类${categories('',true)}</label>
    <label>标签操作<select class="field" name="mode"><option value="add">追加标签</option><option value="remove">移除指定标签</option><option value="replace">替换全部标签</option><option value="clear">清空标签</option></select></label>
    ${input('标签','tags','','placeholder="多个标签用逗号分隔"')}
    <label>星标<select class="field" name="star"><option value="">保持不变</option><option value="yes">添加星标</option><option value="no">取消星标</option></select></label>`, {
    label: `应用到 ${items.length} 个书签`,
    async submit(values) {
      const labels = Core.tags(values.tags);
      if (!labels.length && ['remove','replace'].includes(values.mode)) throw new Error('请先输入标签');
      if (!labels.length && !values.category && !values.star && values.mode !== 'clear') throw new Error('还没有选择要修改的内容');
      await Store.change(data => {
        for (const item of items) {
          const previous = data.meta[item.id]?.tags || [];
          const tags = {add:Core.tags([...previous, ...labels]), remove:previous.filter(tag => !labels.includes(tag)), replace:labels, clear:[]}[values.mode];
          const patch = {tags};
          if (values.category) patch.category = values.category === 'clear' ? '' : values.category.slice(4);
          if (values.star) patch.star = values.star === 'yes';
          Store.patch(data,item.id,patch);
        }
      });
      await done(`已更新 ${items.length} 个书签`);
    }
  });
}

function deleteBookmarks(items) {
  const editable = items.filter(item => !item.readOnly);
  if (!editable.length) return notify('选中的书签均为只读');
  const summary = editable.map(item => `<div class="row">${siteIcon(item)}${details(item)}</div>`).join('');
  const ids = new Set(editable.map(item => item.id));
  const completeGroups = Core.duplicates(library.items).filter(group => group.every(item => ids.has(item.id))).length;
  show(`删除 ${editable.length} 个书签？`, `
    ${completeGroups ? `<p class="danger">包含 ${completeGroups} 组重复书签的全部副本，删除后这些网址将不再保留。请确认选择。</p>` : ''}
    <p class="hint">${Store.native ? '将从浏览器移除这些书签，变更可能同步到其他设备。可在本机 OpenTag 回收站恢复。' : '当前为演示模式，只会删除演示书签。'}${items.length !== editable.length ? '已跳过只读项。' : ''}</p>
    <div>${summary}</div>`, {
    label: `删除 ${editable.length} 个书签`, danger: true,
    async submit() {
      const count = await Store.remove(editable);
      await done(`已删除 ${count} 个书签` + (count < editable.length ? `，${editable.length - count} 个未删除，请检查书签变化或权限` : '，可从回收站恢复'));
    }
  });
}

function recycleBin() {
  const records = library.bin;
  if (!records.length) return show('回收站','<p class="muted">回收站为空。通过 OpenTag 删除的书签会保存在这里。</p>');
  show('回收站', `<p class="hint">恢复时会重新创建书签。原文件夹不存在时，使用第一个可写文件夹。</p>
    ${check('全选','toggle')}<div>${records.map(item => `<div class="row">${check('','tokens',false,item.token)}${siteIcon(item)}${details(item)}<span class="muted">${new Date(item.deleted).toLocaleDateString()}</span></div>`).join('')}</div>`, {
    label: '恢复所选', extra: action('purge','清空回收站','','tool danger') + '<span class="grow"></span>',
    async submit(values, fields) {
      const tokens = new Set(fields.getAll('tokens'));
      if (!tokens.size) throw new Error('请选择需要恢复的书签');
      const count = await Store.restore(tokens, library.folders);
      await done(`已恢复 ${count} 个书签` + (count < tokens.size ? '，未恢复的条目仍在回收站' : ''));
    }
  });
  $('[name=toggle]').onchange = event => $$('[name=tokens]').forEach(box => {box.checked = event.target.checked;});
}

const folderInput = '<input class="field" type="search" name="folderQuery" autocomplete="off" aria-label="搜索书签位置" placeholder="搜索文件夹名或路径，如 书签栏/工作">';

function bindFolderSearch(form, update) {
  const query = form.elements.folderQuery;
  query.onkeydown = event => { if (event.key === 'Enter' && !event.isComposing) event.preventDefault(); };
  query.oninput = () => update(Core.folderMatcher(query.value));
  query.oninput();
}

function clearLocationBranch(id) {
  state.folderRules.delete(id);
  if (!state.includeChildren) return;
  for (const folder of library.locations) {
    if (folder.ancestors.includes(id)) state.folderRules.delete(folder.id);
  }
}

function applyLocations() {
  state.limit = 90;
  selected.clear();
  render();
  window.scrollTo(0,0);
}

function filterLocations() {
  const rules = state.folderRules;
  const items = Core.search(groups[state.page], {...state, folderRules:null});
  const direct = new Map(), nested = new Map();
  for (const item of items) {
    direct.set(item.parentId, (direct.get(item.parentId) || 0) + 1);
    for (const id of item.folderIds) nested.set(id, (nested.get(id) || 0) + 1);
  }
  const form = show('书签位置', `${folderInput}
    <div class="inline">${check('包含子文件夹','nested',state.includeChildren)}<span class="grow"></span>
      <div class="inline"><span class="muted" id="location-count" aria-live="polite"></span>
        <button type="button" class="icon-btn" id="reset-locations" title="清除位置筛选" aria-label="清除位置筛选" hidden>${icon('rotate-ccw',15)}</button>
      </div>
    </div>
    <div id="locations" role="group" aria-label="可多选文件夹"></div>`);
  const toggle = form.elements.nested;
  const list = $('#locations');
  const collapsed = new Set();
  function syncSelection() {
    const checked = new Set(), partial = new Set();
    for (const {id, ancestors} of library.locations) {
      const inherited = toggle.checked && Core.inSelectedTree(ancestors, rules);
      const included = rules.get(id) ?? inherited;
      if (included) checked.add(id);
      if (toggle.checked && included !== inherited) {
        for (const ancestor of ancestors) partial.add(ancestor);
      }
    }
    for (const box of list.querySelectorAll('input')) {
      box.indeterminate = partial.has(box.value);
      box.checked = !box.indeterminate && checked.has(box.value);
    }
    $('#location-count').textContent = `${rules.size ? `已选 ${checked.size} 个位置` : '全部位置'} · ${visible.length} 个书签`;
    $('#reset-locations').hidden = !rules.size;
  }
  bindFolderSearch(form, matches => {
    const counts = toggle.checked ? nested : direct;
    const searching = !!form.elements.folderQuery.value.trim();
    const children = new Map();
    for (const folder of library.locations.toReversed()) {
      if (!children.has(folder.id) && !matches(folder.path)) continue;
      const parent = folder.ancestors.at(-1);
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(folder);
    }
    function branch(parent) {
      return children.get(parent).reverse().map(({id, title, path, ancestors}) => {
        const expanded = searching || !collapsed.has(id);
        const arrow = children.has(id) ? `<button type="button" class="icon-btn location-toggle" data-branch="${esc(id)}" aria-expanded="${expanded}" aria-label="展开或收起 ${esc(path)}">${icon('chevron-right',15)}</button>` : '';
        return `<li style="--depth:${ancestors.length}">
          <div class="location-row">${arrow}<label class="location" data-folder="${esc(id)}" title="${esc(path)}">
            <input type="checkbox" value="${esc(id)}" aria-label="${esc(path)}">
            ${icon('folder',17)}<span>${esc(title)}</span><span class="count">${counts.get(id) || 0}</span></label></div>
          ${arrow ? `<ul ${expanded ? '' : 'hidden'}>${branch(id)}</ul>` : ''}</li>`;
      }).join('');
    }
    list.innerHTML = children.size ? `<ul>${branch()}</ul>` : '<p class="muted">未找到匹配的文件夹</p>';
    syncSelection();
  });
  list.onclick = event => {
    const button = event.target.closest('[data-branch]');
    if (!button) return;
    const hide = button.getAttribute('aria-expanded') === 'true';
    button.setAttribute('aria-expanded', String(!hide));
    button.parentElement.nextElementSibling.hidden = hide;
    if (form.elements.folderQuery.value.trim()) return;
    if (hide) collapsed.add(button.dataset.branch);
    else collapsed.delete(button.dataset.branch);
  };
  list.onchange = event => {
    const {value:id, checked} = event.target;
    const folder = library.locations.find(entry => entry.id === id);
    if (!folder) return;
    clearLocationBranch(id);
    const inherited = toggle.checked && Core.inSelectedTree(folder.ancestors, rules);
    if (checked !== inherited) rules.set(id, checked);
    applyLocations();
    syncSelection();
  };
  toggle.onchange = () => {
    state.includeChildren = toggle.checked;
    for (const {id, ancestors} of library.locations) {
      if (rules.get(id) === (toggle.checked && Core.inSelectedTree(ancestors, rules))) rules.delete(id);
    }
    applyLocations();
    form.elements.folderQuery.oninput();
  };
  $('#reset-locations').onclick = () => {
    rules.clear();
    applyLocations();
    form.elements.folderQuery.value = '';
    form.elements.folderQuery.oninput();
  };
  form.elements.folderQuery.focus();
}

function filterTags() {
  const list = labelCounts(groups[state.page]);
  if (!list.length && !state.filters.length) return show('标签筛选','<p class="muted">当前分类还没有标签，可先使用智能打标或编辑书签。</p>');
  const choices = new Set(state.filters);
  const form = show('标签筛选', `<p class="muted">同时匹配所有选中的标签</p>
    <input class="field" name="query" placeholder="查找标签，支持全拼和首字母…"><div class="wrap">${list.map(([name,count]) => `<button type="button" class="choice ${choices.has(name) ? 'active' : ''}" aria-pressed="${choices.has(name)}" data-tag="${esc(name)}"><span class="truncate">${esc(name)}</span>${count}</button>`).join('')}</div>`, {
    label:'应用筛选', extra: '<button type="button" class="tool accent" id="reset">重置</button><span class="grow"></span>',
    submit() { state.filters = [...choices]; selected.clear(); state.limit = 90; modal.close(); render(); }
  });
  form.elements.query.oninput = event => {
    const matches = Core.textMatcher(event.target.value);
    $$('.choice').forEach(button => { button.hidden = !matches(button.dataset.tag); });
  };
  function updateChoice(button) {
    const active = choices.has(button.dataset.tag);
    button.classList.toggle('active',active);
    button.setAttribute('aria-pressed',String(active));
  }
  $$('.choice').forEach(button => button.onclick = () => {
    const tag = button.dataset.tag;
    if (choices.has(tag)) choices.delete(tag); else choices.add(tag);
    updateChoice(button);
  });
  $('#reset').onclick = () => { choices.clear(); $$('.choice').forEach(updateChoice); };
}

function manager(kind = 'tag') {
  const folder = kind === 'category';
  const list = folder ? library.categories.map(name => [name, groups['cat:' + name].length]) : labelCounts(library.items);
  const form = show('标签与分类管理', `
    <div class="segments">${action('manage','标签','',folder ? '' : 'active','tag')}${action('manage','分类','',folder ? 'active' : '','category')}</div>
    ${folder ? action('category','新建分类','plus') : '<input class="field" name="query" placeholder="查找标签，支持全拼和首字母…">'}
    <div>${list.map(([name,count]) => `<div class="row" data-name="${esc(name)}">${icon(folder ? 'folder' : 'tag',16)}
      <button type="button" class="grow" data-action="locate" data-value="${esc(name)}"><span class="truncate">${esc(name)}</span><span class="count">${count}</span></button>
      ${small('rename','重命名','pencil',name)}${small('discard','删除','trash-2',name)}</div>`).join('') || '<p class="muted">暂无内容</p>'}</div>`);
  form.dataset.kind = kind;
  if (!folder) form.elements.query.oninput = event => {
    const matches = Core.textMatcher(event.target.value);
    $$('#modal .row').forEach(row => { row.hidden = !matches(row.dataset.name); });
  };
}

function changeLabel(kind, previous = '', remove = false) {
  const folder = kind === 'category';
  const type = folder ? '分类' : '标签';
  const title = (remove ? '删除' : previous ? '重命名' : '新建') + type;
  const hint = remove ? `<p>确定移除${type}「${esc(previous)}」？相关书签会保留。${folder ? '这些书签将移至未分类。' : ''}</p>` :
    input(type + '名称','name',previous,'required maxlength="40"') + (!folder ? '<p class="muted">改为已有标签的名称可合并标签。</p>' : '');
  const form = show(title,hint, {
    danger:remove, label:remove ? '确认删除' : '保存',
    async submit(values) {
      const next = remove ? '' : values.name.trim();
      if (!remove && (!next || /[,，、;；\n]|^#/.test(next))) throw new Error('名称不能为空、以 # 开头或含分隔符');
      await Store.change(data => {
        if (folder) {
          if (next !== previous && data.categories.includes(next)) throw new Error('该分类已存在');
          if (!previous) data.categories.push(next);
          else data.categories = data.categories.map(name => name === previous ? next : name).filter(Boolean);
        }
        if (!previous) return;
        for (const item of [...Object.values(data.meta), ...data.bin]) {
          if (folder && item.category === previous) item.category = next;
          if (!folder && item.tags) item.tags = Core.tags(item.tags.map(tag => tag === previous ? next : tag));
        }
      });
      if (folder && previous && state.page === 'cat:' + previous) state.page = next ? 'cat:' + next : 'all';
      if (!folder) state.filters = Core.tags(state.filters.map(tag => tag === previous ? next : tag));
      await done(title + '成功');
      if (previous) manager(kind);
    }
  });
  if (!remove) form.elements.namedItem('name').select();
}

Object.assign(actions, {
  close: () => modal.close(),
  add: () => editBookmark(), edit: (value, button, item) => editBookmark(item),
  batch: batchEdit, delete: (value, button, item) => deleteBookmarks(value ? [item] : selectedItems()),
  bin: recycleBin,
  purge() {
    const tokens = new Set(library.bin.map(record => record.token));
    show('清空回收站？',`<p>将永久移除 ${tokens.size} 条本地备份，此操作不可撤销。</p>`, {
      danger:true,label:'永久清空',async submit() {
        await Store.change(data => {data.bin = data.bin.filter(item => !tokens.has(item.token));});
        await done('回收站已清空');
      }
    });
  },
  location: filterLocations, filter: filterTags,
  manage: value => manager(value || 'tag'),
  locate(value) {
    const folder = $('#modal form').dataset.kind === 'category';
    modal.close(); actions.page(folder ? 'cat:' + value : 'all');
    if (!folder) actions.tag(value);
  },
  category: () => changeLabel('category'),
  rename: value => changeLabel($('#modal form').dataset.kind,value),
  discard: value => changeLabel($('#modal form').dataset.kind,value,true)
});
