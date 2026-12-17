const input = (label, name, value = '', attrs = '') => `<label>${label}<input class="field" name="${name}" value="${esc(value)}" ${attrs}></label>`;
const option = (value, label, current) => `<option value="${esc(value)}" ${value === current ? 'selected' : ''}>${esc(label)}</option>`;
const categories = (current = '', batch = false) => `<select name="category" class="field">${batch ? option('',t('keepUnchanged'),'') : ''}${option(batch ? 'clear' : '',t('uncategorized'),current)}${library.categories.map(name => option(batch ? 'cat:' + name : name,I18n.cat(name),current)).join('')}</select>`;
const check = (label, name, checked = false, value = 'on') => `<label class="inline"><input type="checkbox" name="${name}" value="${esc(value)}" ${checked ? 'checked' : ''}>${esc(label)}</label>`;
const selectedItems = () => visible.filter(item => selected.has(item.id));
const details = item => `<div class="grow"><strong class="truncate">${esc(item.title || item.url)}</strong><div class="muted truncate">${esc(item.host || item.url)}</div>${item.folder ? folderLine(item) : ''}</div>`;
let controller;

function show(title, body, { submit, label = t('save'), extra = '', danger = false, wide = false, cancel = t('cancel') } = {}) {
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

// 在用户选择的网页中执行，不能引用扩展页面的变量。
function readPageContext(url) {
  if (location.href !== url) return;
  function clean(text) {
    return text.replace(/(?:(?:[a-z][\w+.-]*:)?\/\/|www\.)[^\s，。；！？、]+/gi, address => {
      try { return new URL(/^www\./i.test(address) ? 'https://' + address : address, location.href).hostname; }
      catch { return ''; }
    }).replace(/\s+/g, ' ').trim().slice(0,400);
  }
  function visibleText(root, range) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let text = '';
    for (let node = root; node && text.length < 400; node = walker.nextNode()) {
      if (node.nodeType !== Node.TEXT_NODE || (range && !range.intersectsNode(node))) continue;
      const parent = node.parentElement;
      if (parent.isContentEditable || parent.closest('script,style,noscript,textarea,select,[hidden],[aria-hidden=true]') ||
          !parent.checkVisibility({checkOpacity:true, checkVisibilityCSS:true})) continue;
      const start = node === range?.startContainer ? range.startOffset : 0;
      const end = node === range?.endContainer ? range.endOffset : node.length;
      text += node.data.slice(start, Math.min(end, start + 400 - text.length));
    }
    return clean(text);
  }
  const selection = window.getSelection();
  const range = selection?.rangeCount && !selection.isCollapsed && selection.getRangeAt(0);
  const quote = range ? visibleText(range.commonAncestorContainer,range) : '';
  let heading = '';
  for (const node of document.querySelectorAll('h1')) {
    heading = visibleText(node);
    if (heading) break;
  }
  const description = clean(document.querySelector('meta[name="description" i]')?.content || '');
  const og = clean(document.querySelector('meta[property="og:description" i]')?.content || '');
  const excerpt = [...new Set([quote,heading,description,og].filter(Boolean))].join(' · ').slice(0,400);
  return {excerpt, note:quote || description || og || heading};
}

async function bookmarkPage(tab) {
  if (!Core.safeUrl(tab.url)) throw new Error(t('pageUnavailable'));
  let context;
  if (config.capturePage !== false) {
    const [injection] = await chrome.scripting.executeScript({
      target:{tabId:tab.id}, func:readPageContext, args:[tab.url]
    }).catch(() => []);
    context = injection?.result;
  }
  editBookmark(null,tab,context);
}

function editBookmark(item, source = item, context) {
  const initial = state.page.startsWith('cat:') ? state.page.slice(4) : '';
  const locked = item?.readOnly ? 'disabled' : '';
  const folderList = library.folders.map(folder => option(folder.id,folder.path,item?.parentId)).join('');
  const form = show(item ? t('editBookmark') : t('addBookmark'), `
    ${locked ? `<p class="hint">${esc(t('readOnlyHint'))}</p>` : ''}
    ${input(t('fieldUrl'),'url',source?.url,`required type="url" placeholder="https://example.com" ${locked}`)}
    ${input(t('fieldTitle'),'title',source?.title,`placeholder="${esc(t('titlePlaceholder'))}" ${locked}`)}
    <label>${esc(t('browserFolder'))}<select class="field" required name="parentId" ${locked}>${folderList}</select></label>
    <label>${esc(t('category'))}${categories(item?.category ?? initial)}</label>
    ${input(t('tags'),'tags',(item?.tags || state.filters).join(I18n.isEn() ? ', ' : '，'),`placeholder="${esc(t('tagsPlaceholder'))}"`)}
    <label>${esc(t('note'))}<textarea rows="2" class="field" name="note" placeholder="${esc(t('notePlaceholder'))}">${esc(item?.note || context?.note)}</textarea></label>
    ${context?.excerpt ? `<div class="hint">
      <details><summary>${esc(t('capturedPage'))}</summary>${esc(context.excerpt)}</details>
      <div class="inline"><button class="tool accent" type="button" id="page-local">${esc(t('pageLocalTags'))}</button>
      ${config.remote ? `<button class="tool accent" type="button" id="page-ai">${icon('sparkles',15)}${esc(t('pageAiTags'))}</button>` : ''}</div>
    </div>` : !item && source && config.capturePage !== false && !context ? `<p class="muted">${esc(t('captureUnavailable'))}</p>` : ''}
    ${check(t('markStar'),'star',item?.star)}`, {
    label: item ? t('saveChanges') : t('addBookmark'),
    async submit(values) {
      const url = values.url?.trim() || item?.url;
      if (!Core.safeUrl(url) && item?.url !== url) throw new Error(t('invalidUrl'));
      const title = values.title?.trim() || (item ? '' : Core.host(url));
      const tags = Core.tags(values.tags);
      await Store.edit(item, { title, url, parentId: values.parentId }, {
        note: values.note.trim(), tags, category: values.category, star: !!values.star
      });
      const automatic = Store.native && !item && !tags.length && config.autoTag !== 'off' &&
        (config.autoTag !== 'remote' || (config.autoApproved && !config.keyUnavailable));
      await done(item ? t('bookmarkUpdated') : automatic ? t('bookmarkAddedAuto') : t('bookmarkAdded'), !item);
    }
  });
  if (context?.excerpt) bindPageSuggestions(form,source.url,context.excerpt,controller.signal);
  if (!locked) form.elements.url.focus();
}

function bindPageSuggestions(form, url, excerpt, signal) {
  const fields = form.elements;
  const buttons = form.querySelectorAll('#page-local, #page-ai');
  for (const button of buttons) button.onclick = async () => {
    if (fields.url.value.trim() !== url) return report(new Error(t('captureUrlChanged')));
    const parentId = fields.parentId.value;
    const page = {title:fields.title.value, host:Core.host(url), parentId, excerpt,
      folder:fields.parentId.selectedOptions[0].textContent};
    const settings = {...config, allowNewCategories:false, usePageContext:true};
    const save = form.querySelector('[type=submit]');
    $('#error').textContent = '';
    save.disabled = true;
    for (const entry of buttons) entry.disabled = true;
    try {
      let answer;
      if (button.id === 'page-ai') {
        if (!await confirmAI(settings,'capture',signal,1,excerpt)) return;
        [answer] = await AI.suggest(settings,[page],library.categories,signal);
      } else {
        answer = Core.localSuggestion(page,library.categories,Core.learningIndex(library.items));
      }
      if (signal.aborted) return;
      const tags = Core.mergeTags(Core.tags(fields.tags.value),answer.tags.map(Core.tagSpelling(library.items)));
      fields.tags.value = tags.join(I18n.isEn() ? ', ' : '，');
      fields.category.value ||= answer.category;
      fields.note.value ||= answer.note || '';
    } catch (error) {
      if (!signal.aborted) report(error);
    } finally {
      save.disabled = false;
      for (const entry of buttons) entry.disabled = false;
    }
  };
}

function exportMarkdown() {
  const items = selected.size ? selectedItems() : visible;
  const scope = t(selected.size ? 'scopeSelected' : 'scopeCurrent', { count: items.length });
  const markdown = Core.markdown(items);
  show(t('exportMarkdown'), `<label>${esc(scope)}<textarea id="markdown-preview" class="field" rows="12" readonly spellcheck="false">${esc(markdown)}</textarea></label>`, {
    wide: true, label: t('downloadMarkdown'),
    extra: action('copyMarkdown',t('copyMarkdown'),'copy') + '<span class="grow"></span>',
    submit() {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }));
      link.download = 'OpenTag.md';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      modal.close();
    }
  });
}

function batchEdit() {
  const items = selectedItems();
  show(t('batchEditTitle', { count: items.length }), `
    <label>${esc(t('category'))}${categories('',true)}</label>
    <label>${esc(t('tagAction'))}<select class="field" name="mode"><option value="add">${esc(t('tagAdd'))}</option><option value="remove">${esc(t('tagRemove'))}</option><option value="replace">${esc(t('tagReplace'))}</option><option value="clear">${esc(t('tagClear'))}</option></select></label>
    ${input(t('tags'),'tags','',`placeholder="${esc(t('tagsPlaceholder'))}"`)}
    <label>${esc(t('starField'))}<select class="field" name="star"><option value="">${esc(t('keepUnchanged'))}</option><option value="yes">${esc(t('starAdd'))}</option><option value="no">${esc(t('starRemove'))}</option></select></label>`, {
    label: t('applyToBookmarks', { count: items.length }),
    async submit(values) {
      const labels = Core.tags(values.tags);
      if (!labels.length && ['remove','replace'].includes(values.mode)) throw new Error(t('enterTagsFirst'));
      if (!labels.length && !values.category && !values.star && values.mode !== 'clear') throw new Error(t('nothingToChange'));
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
      await done(t('bookmarksUpdated', { count: items.length }));
    }
  });
}

function deleteBookmarks(items) {
  const editable = items.filter(item => !item.readOnly);
  if (!editable.length) return notify(t('allReadOnly'));
  const summary = editable.map(item => `<div class="row">${siteIcon(item)}${details(item)}</div>`).join('');
  const ids = new Set(editable.map(item => item.id));
  const completeGroups = Core.duplicates(library.items).filter(group => group.every(item => ids.has(item.id))).length;
  show(t('deleteBookmarksTitle', { count: editable.length }), `
    ${completeGroups ? `<p class="danger">${esc(t('deleteCompleteDupes', { count: completeGroups }))}</p>` : ''}
    <p class="hint">${esc(Store.native ? t('deleteNativeHint') : t('deleteDemoHint'))}${items.length !== editable.length ? esc(t('skippedReadOnly')) : ''}</p>
    <div>${summary}</div>`, {
    label: t('deleteCountBtn', { count: editable.length }), danger: true,
    async submit() {
      const count = await Store.remove(editable);
      await done(count < editable.length ? t('deletedPartial', { count, failed: editable.length - count }) : t('deletedBin', { count }));
    }
  });
}

function recycleBin() {
  const records = library.bin;
  if (!records.length) return show(t('recycleBin'),`<p class="muted">${esc(t('binEmpty'))}</p>`);
  show(t('recycleBin'), `<p class="hint">${esc(t('binRestoreHint'))}</p>
    ${check(t('selectAll'),'toggle')}<div>${records.map(item => `<div class="row">${check('','tokens',false,item.token)}${siteIcon(item)}${details(item)}<span class="muted">${new Date(item.deleted).toLocaleDateString(I18n.locale())}</span></div>`).join('')}</div>`, {
    label: t('restoreSelected'), extra: action('purge',t('emptyBin'),'','tool danger') + '<span class="grow"></span>',
    async submit(values, fields) {
      const tokens = new Set(fields.getAll('tokens'));
      if (!tokens.size) throw new Error(t('selectToRestore'));
      const count = await Store.restore(tokens, library.folders);
      await done(count < tokens.size ? t('restoredPartial', { count }) : t('restoredCount', { count }));
    }
  });
  $('[name=toggle]').onchange = event => $$('[name=tokens]').forEach(box => {box.checked = event.target.checked;});
}

const folderInput = () => `<input class="field" type="search" name="folderQuery" autocomplete="off" aria-label="${esc(t('folderSearchAria'))}" placeholder="${esc(t('folderSearchPlaceholder'))}">`;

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
  const form = show(t('bookmarkLocation'), `${folderInput()}
    <div class="inline">${check(t('includeSubfolders'),'nested',state.includeChildren)}<span class="grow"></span>
      <div class="inline"><span class="muted" id="location-count" aria-live="polite"></span>
        <button type="button" class="icon-btn" id="reset-locations" title="${esc(t('clearLocationFilter'))}" aria-label="${esc(t('clearLocationFilter'))}" hidden>${icon('rotate-ccw',15)}</button>
      </div>
    </div>
    <div id="locations" role="group" aria-label="${esc(t('multiSelectFoldersAria'))}"></div>`);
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
    $('#location-count').textContent = rules.size ? t('locationCountSelected', { selected: checked.size, total: visible.length }) : t('locationCountAll', { total: visible.length });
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
        const arrow = children.has(id) ? `<button type="button" class="icon-btn location-toggle" data-branch="${esc(id)}" aria-expanded="${expanded}" aria-label="${esc(t('toggleBranchAria', { path }))}">${icon('chevron-right',15)}</button>` : '';
        return `<li style="--depth:${ancestors.length}">
          <div class="location-row">${arrow}<label class="location" data-folder="${esc(id)}" title="${esc(path)}">
            <input type="checkbox" value="${esc(id)}" aria-label="${esc(path)}">
            ${icon('folder',17)}<span>${esc(title)}</span><span class="count">${counts.get(id) || 0}</span></label></div>
          ${arrow ? `<ul ${expanded ? '' : 'hidden'}>${branch(id)}</ul>` : ''}</li>`;
      }).join('');
    }
    list.innerHTML = children.size ? `<ul>${branch()}</ul>` : `<p class="muted">${esc(t('noMatchingFolders'))}</p>`;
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
  if (!list.length && !state.filters.length) return show(t('tagFilter'),`<p class="muted">${esc(t('noTagsInCategory'))}</p>`);
  const choices = new Set(state.filters);
  const form = show(t('tagFilter'), `<p class="muted">${esc(t('matchAllSelectedTags'))}</p>
    <input class="field" name="query" placeholder="${esc(t('findTagPlaceholder'))}"><div class="wrap">${list.map(([name,count]) => `<button type="button" class="choice ${choices.has(name) ? 'active' : ''}" aria-pressed="${choices.has(name)}" data-tag="${esc(name)}"><span class="truncate">${esc(name)}</span>${count}</button>`).join('')}</div>`, {
    label:t('applyFilter'), extra: `<button type="button" class="tool accent" id="reset">${esc(t('reset'))}</button><span class="grow"></span>`,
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
  const form = show(t('tagCategoryManager'), `
    <div class="segments">${action('manage',t('tags'),'',folder ? '' : 'active','tag')}${action('manage',t('category'),'',folder ? 'active' : '','category')}</div>
    ${folder ? action('category',t('newCategory'),'plus') : `<div class="inline">
      <input class="field grow" name="query" placeholder="${esc(t('findTagPlaceholder'))}">
      ${action('auditTags',t('auditTags'),'tags','btn secondary compact')}</div>`}
    <div>${list.map(([name,count]) => `<div class="row" data-name="${esc(name)}">${icon(folder ? 'folder' : 'tag',16)}
      <button type="button" class="grow" data-action="locate" data-value="${esc(name)}"><span class="truncate">${esc(folder ? I18n.cat(name) : name)}</span><span class="count">${count}</span></button>
      ${small('rename',t('rename'),'pencil',name)}${small('discard',t('delete'),'trash-2',name)}</div>`).join('') || `<p class="muted">${esc(t('noContent'))}</p>`}</div>`);
  form.dataset.kind = kind;
  if (!folder) form.elements.query.oninput = event => {
    const matches = Core.textMatcher(event.target.value);
    $$('#modal .row').forEach(row => { row.hidden = !matches(row.dataset.name); });
  };
}

function changeLabel(kind, previous = '', remove = false) {
  const folder = kind === 'category';
  const type = folder ? t('category') : t('tags');
  const title = t(remove ? 'deleteItem' : previous ? 'renameItem' : 'newItem', { type });
  const displayPrevious = folder ? I18n.cat(previous) : previous;
  const hint = remove ? `<p>${esc(t('removeLabelConfirm', { type, name: displayPrevious }))}${folder ? esc(t('removeCategoryExtra')) : ''}</p>` :
    input(t('labelName', { type }),'name',previous,'required maxlength="40"') + (!folder ? `<p class="muted">${esc(t('mergeTagHint'))}</p>` : '');
  const form = show(title,hint, {
    danger:remove, label:remove ? t('confirmDelete') : t('save'),
    async submit(values) {
      const next = remove ? '' : values.name.trim();
      if (!remove && (!next || /[,，、;；\n]|^#/.test(next))) throw new Error(t('invalidNameError'));
      await Store.change(data => {
        if (folder) {
          if (next !== previous && data.categories.includes(next)) throw new Error(t('categoryExistsError'));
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
      await done(t('actionSucceeded', { title }));
      if (previous) manager(kind);
    }
  });
  if (!remove) form.elements.namedItem('name').select();
}

Object.assign(actions, {
  close: () => modal.close(),
  add: () => editBookmark(), edit: (value, button, item) => editBookmark(item),
  markdown: exportMarkdown,
  async copyMarkdown() {
    await navigator.clipboard.writeText($('#markdown-preview').value);
    modal.close();
    notify(t('markdownCopied'));
  },
  batch: batchEdit, delete: (value, button, item) => deleteBookmarks(value ? [item] : selectedItems()),
  bin: recycleBin,
  purge() {
    const tokens = new Set(library.bin.map(record => record.token));
    show(t('purgeBinTitle'),`<p>${esc(t('purgeBinBody', { count: tokens.size }))}</p>`, {
      danger:true,label:t('purgeBinBtn'),async submit() {
        await Store.change(data => {data.bin = data.bin.filter(item => !tokens.has(item.token));});
        await done(t('binPurged'));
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
