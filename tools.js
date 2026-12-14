async function confirmAI(settings, purpose, signal, count) {
  const target = purpose === 'models' ? AI.apiUrl(settings, 'models') : AI.endpoint(settings);
  const domain = `${target.protocol}//${target.hostname.toLowerCase()}`;
  const consented = await Store.aiConsents();
  if (consented.includes(domain) && await AI.hasAccess(target)) return !signal.aborted;
  if (signal.aborted) return false;
  const fields = '提示词、书签标题、域名和参考分类名称' + (settings.useFolderContext ? '，以及直属目录名和同目录参考标题' : '');
  const notices = {
    models: '仅请求可用模型列表，不发送提示词或书签。',
    test: '发送模型名称、提示词和示例数据测试连接，不发送真实书签。',
    manual: `本次为 ${count} 个书签打标。将分批发送${fields}，包括本次补充要求。结果由你预览后决定是否写入。`,
    auto: `保存后，新增的无标签书签（含浏览器同步的书签）会在后台自动发送${fields}，直接写入打标结果，不再逐次询问。可在「自动打标」切回本地规则或关闭。`
  };
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-labelledby','consent-heading');
  dialog.innerHTML = `<form method="dialog"><div class="modal-body stack">
    <h2 id="consent-heading">${purpose === 'auto' ? '允许后台自动发送？' : '确认发送给模型服务？'}</h2>
    <div class="hint">接收方：<strong>${esc(domain)}</strong></div>
    <p>${esc(notices[purpose])}</p>
    <p class="muted">${settings.key ? '请求会附带 API Key 用于认证。' : ''}数据由该服务按其隐私政策处理，可能产生费用。请确认服务可信、内容不含敏感信息。<a class="accent" href="docs/privacy.html" target="_blank" rel="noopener noreferrer">隐私政策</a></p>
    <p class="muted">同意后，后续对同一域名的所有请求（拉取模型、测试连接、手动/自动打标）均不再重复询问；可随时在设置中恢复询问。</p>
    </div><div class="modal-foot"><button class="btn secondary" autofocus>取消</button>
    <button class="btn primary" value="allow">${purpose === 'auto' ? '同意并开启' : '同意并发送'}</button></div></form>`;
  document.body.append(dialog);
  const cancel = () => dialog.close();
  signal.addEventListener('abort', cancel);
  try {
    const approved = await new Promise((resolve, reject) => {
      dialog.onclose = () => { if (dialog.returnValue !== 'allow') resolve(false); };
      dialog.onsubmit = event => {
        if (event.submitter?.value === 'allow') AI.authorize(target).then(() => resolve(!signal.aborted), reject);
      };
      dialog.showModal();
    });
    if (approved) await Store.grantAiConsent(domain);
    return approved && !signal.aborted;
  } finally {
    signal.removeEventListener('abort', cancel);
    dialog.remove();
  }
}

function folderContextOption(enabled, scope) {
  return `<div>${check('允许 AI 参考书签目录与同目录标题','useFolderContext',enabled)}
    <p class="muted">${scope}额外发送直属文件夹名和本次打标范围内同目录的最多 3 个参考标题，帮助识别“用户中心”等模糊页面。不会发送完整路径或未参与打标的书签。</p></div>`;
}

function aiSettings(initialSection) {
  const section = initialSection === 'quick' ? 'quick' : 'ai';
  const local = !config.remote;
  const automatic = config.autoTag || 'local';
  const form = show('设置', `
    <div class="settings-layout">
      <div class="settings-menu" role="tablist" aria-label="设置分类">
        <button type="button" class="${section === 'ai' ? 'active' : ''}" role="tab" aria-selected="${section === 'ai'}" aria-controls="settings-section-ai" data-section="ai">${icon('sparkles',16)}<span>AI 打标</span></button>
        <button type="button" class="${section === 'quick' ? 'active' : ''}" role="tab" aria-selected="${section === 'quick'}" aria-controls="settings-section-quick" data-section="quick">${icon('keyboard',16)}<span>快捷搜索</span><span class="mode" id="settings-shortcut-badge" hidden></span></button>
      </div>
      <div class="settings-content">
        <div id="settings-section-ai" class="stack" ${section === 'ai' ? '' : 'hidden'}>
          <div class="segments" id="settings-tabs">
            <button type="button" class="active" aria-pressed="true" aria-controls="connection">${icon('settings',16)}连接与模式</button>
            <button type="button" aria-pressed="false" aria-controls="prompt-options">${icon('sparkles',16)}打标提示词</button>
            <button type="button" aria-pressed="false" aria-controls="automatic">${icon('tags',16)}自动打标</button>
          </div>
          <div id="connection" class="stack">
          <div class="mode-options">
            <label><input type="radio" name="engine" value="local" ${local ? 'checked' : ''}>本地规则 · 离线打标，无需密钥</label>
            <label><input type="radio" name="engine" value="remote" ${local ? '' : 'checked'}>AI 模型 · Chat Completions 兼容接口</label>
          </div>
          <div class="stack" id="remote" ${local ? 'hidden' : ''}>
            ${input('API 地址（含版本路径）','endpoint',config.endpoint,'placeholder="https://api.example.com/v1" autocomplete="off"')}
            ${input('API Key','key','','type="password" placeholder="本地服务无密钥时可留空" autocomplete="off"')}
            ${Store.native ? check('在本机记住密钥（加密保存，不同步）','rememberKey',config.key && !config.sessionKeyId) : ''}
            ${config.keyUnavailable ? '<p class="hint">密钥已失效，AI 打标已暂停。请重新填写密钥并保存。</p>' : ''}
            <div>
              <label for="model-id">模型名称</label>
              <div class="model-picker">
                <div class="model-combo grow">
                  <input class="field" id="model-id" name="model" value="${esc(config.model)}" placeholder="搜索或手动输入模型 ID" autocomplete="off" aria-describedby="model-status" role="combobox" aria-autocomplete="list" aria-controls="model-list" aria-expanded="false">
                  <button type="button" class="icon-btn" id="toggle-models" aria-label="展开或收起全部模型" aria-controls="model-list" tabindex="-1" hidden>${icon('chevron-down',17)}</button>
                  <div id="model-list" role="listbox" aria-label="可用模型" hidden></div>
                </div>
                <button type="button" class="btn secondary" id="fetch-models">${icon('rotate-ccw',16)}拉取模型</button>
              </div>
              <p class="muted" id="model-status" role="status"></p>
              <button type="button" class="accent" id="forget-models" hidden>恢复域名授权询问</button>
            </div>
            <p class="muted">支持完整接口地址，或自动追加 /chat/completions。${Store.native ? '默认仅在本次会话保留密钥，重启浏览器或重新加载扩展后需要重新输入。' : '密钥仅保存在当前演示会话。'}切换本地规则并保存可移除密钥。</p>
            <div class="inline">${action('test','测试连接','link-2')}<span id="test-status" class="muted"></span></div>
          </div>
          <p class="hint" id="privacy"></p>
          <a class="muted accent" href="docs/privacy.html" target="_blank" rel="noopener noreferrer">隐私政策 · Privacy Policy ↗</a>
          </div>
          <div id="prompt-options" class="stack" hidden>
            <p class="hint">AI 会同时提取品牌、功能等具体标签和用途、别称、缩写等检索词，合并去重后保存为标签。</p>
            ${folderContextOption(config.useFolderContext, '开启后，手动和后台 AI 打标会')}
            <div class="inline"><label for="prompt" class="grow">默认打标提示词</label><button type="button" class="tool accent" id="reset-prompt">${icon('rotate-ccw',15)}恢复默认</button></div>
            <textarea class="field prompt-text" id="prompt" name="prompt" rows="10" maxlength="4000" placeholder="留空使用默认提示词">${esc(AI.effectivePrompt(config.prompt))}</textarea>
            <p class="muted">可指定关注的领域、标签粒度、语言和命名习惯。输出格式由插件处理，无需编写 JSON。请勿在提示词里填写密钥或隐私信息。</p>
            ${check('允许 AI 建议新分类','allowNewCategories',config.allowNewCategories !== false)}
            <p class="hint">标签始终可以自由生成。关闭此选项只限制分类。手动打标需预览确认，后台 AI 打标会直接创建允许的新分类。提示词只在 AI 模型模式生效。</p>
          </div>
          <div id="automatic" class="stack" hidden>
            <label>新增书签时<select class="field" name="autoTag" ${Store.native ? '' : 'disabled'}>
              ${option('local','本地规则 · 离线自动打标（默认）',automatic)}
              ${option('remote','AI 模型 · 使用已配置的模型和提示词',automatic)}
              ${option('off','关闭 · 仅手动打标',automatic)}
            </select></label>
            <p class="hint" id="auto-info" aria-live="polite"></p>
            <p class="muted">仅处理在浏览器或 OpenTag 中新增的无标签网页书签。后台直接写入标签、补全分类，不弹预览，不移动书签。使用 AI 时还会为空白备注生成简介。无需保持管理页打开。</p>
            <p class="muted" id="auto-status"></p>
          </div>
        </div>
        <div id="settings-section-quick" class="stack" ${section === 'quick' ? '' : 'hidden'}>
          ${ShortcutSettings.html()}
        </div>
      </div>
    </div>`, {
    label: '保存设置', wide:true,
    async submit(values, fields, signal) {
      const settings = readSettings(values);
      if (settings.remote && config.keyUnavailable && !settings.key && settings.endpoint === config.endpoint) {
        throw new Error('请重新填写密钥。如需取消密钥，请先切换到本地规则并保存。');
      }
      if (settings.autoTag === 'remote') {
        if (!await confirmAI(settings,'auto',signal)) return;
        settings.autoApproved = crypto.randomUUID();
      } else if (settings.remote) AI.endpoint(settings);
      if (signal.aborted) return;
      await Store.settings(settings);
      modal.close();
      await refresh();
      notify('AI 设置已保存');
    }
  });
  modal.classList.add('settings-dialog');
  form.elements.key.value = config.key || '';
  function update() {
    const remote = form.elements.engine.value === 'remote';
    const context = remote && form.elements.useFolderContext.checked;
    const auto = form.elements.autoTag;
    auto.querySelector('[value=remote]').disabled = !remote;
    if (!remote && auto.value === 'remote') auto.value = 'local';
    const hints = {
      local: '根据标题、域名和所在文件夹提取标签，不上传数据。' + (remote ? '' : '如需后台使用 AI，请先在「连接与模式」选择 AI 模型。'),
      remote: `保存后，插件会自动将新书签的标题、域名、分类名称和提示词发送给所选模型。${context ? '还会发送直属目录名和同批同目录参考标题。' : ''}可能产生费用。浏览器同步的书签也可能触发打标。`,
      off: '新增书签将保留你填写的内容，不再触发后台打标。'
    };
    $('#auto-info').textContent = Store.native ? hints[auto.value] : '演示页面无法监听浏览器书签。请在扩展中设置后台打标。';
    $('#remote').hidden = !remote;
    $('#privacy').textContent = remote ? `测试会发送提示词和示例数据。打标时发送提示词、标题、域名和分类名称。${context ? '已允许发送直属目录名和同目录参考标题。' : '默认不发送目录信息。'}不发送完整网址、备注或页面内容。` : '按标题、域名和文件夹提取关键词，不调用 AI，也不发送任何书签信息。';
    $('#test-status').textContent = '';
  }
  form.oninput = event => {
    if (event.target.closest('#settings-section-quick')) return;
    update();
  };
  const sections = $$('.settings-menu button');
  for (const item of sections) item.onclick = () => {
    for (const choice of sections) {
      const active = choice === item;
      choice.classList.toggle('active', active);
      choice.setAttribute('aria-selected', String(active));
      document.getElementById(choice.getAttribute('aria-controls')).hidden = !active;
    }
    $('.modal-body').scrollTop = 0;
  };
  const tabs = $$('#settings-tabs button');
  for (const tab of tabs) tab.onclick = async () => {
    for (const choice of tabs) {
      const active = choice === tab;
      choice.classList.toggle('active',active);
      choice.setAttribute('aria-pressed',String(active));
      document.getElementById(choice.getAttribute('aria-controls')).hidden = !active;
    }
    $('.modal-body').scrollTop = 0;
    if (Store.native && !$('#automatic').hidden) {
      const status = $('#auto-status');
      const {lastAutoTag} = await chrome.storage.local.get('lastAutoTag');
      status.textContent = lastAutoTag ? `最近一次 · ${new Date(lastAutoTag.time).toLocaleString('zh-CN')} · ${lastAutoTag.message}` : '暂无后台打标记录';
    }
  };
  $('#reset-prompt').onclick = () => {
    form.elements.prompt.value = AI.defaultPrompt;
    update();
    form.elements.prompt.focus();
  };
  form.elements.endpoint.addEventListener('input', () => {
    form.elements.useFolderContext.checked = false;
    const reset = form.elements.autoTag.value === 'remote';
    if (reset) form.elements.autoTag.value = 'local';
    if (reset || form.elements.key.value) notify(reset ? '接口已更改，密钥已清空，自动打标已切换为本地规则' : '接口地址已更改，请重新填写对应的密钥');
    form.elements.key.value = '';
    if (Store.native) form.elements.rememberKey.checked = false;
  });
  bindModelPicker(form, controller.signal, update);
  ShortcutSettings.mount(controller.signal);
  update();
}

function bindModelPicker(form, dialogSignal, update) {
  const {endpoint, key, engine, model} = form.elements;
  const button = $('#fetch-models');
  const forget = $('#forget-models');
  const toggle = $('#toggle-models');
  const list = $('#model-list');
  const status = $('#model-status');
  let models = [];
  let filtered = false;
  let active;
  let request;

  function closeList() {
    list.hidden = true;
    model.setAttribute('aria-expanded','false');
    model.removeAttribute('aria-activedescendant');
    active = null;
  }

  function highlight(item) {
    active?.setAttribute('aria-selected','false');
    active = item;
    active.setAttribute('aria-selected','true');
    model.setAttribute('aria-activedescendant',active.id);
    active.scrollIntoView({block:'nearest'});
  }

  function openList(query = '') {
    if (!models.length) return;
    const keyword = query.toLowerCase();
    const matches = keyword ? models.filter(id => id.toLowerCase().includes(keyword)) : models;
    filtered = matches.length !== models.length;
    closeList();
    list.innerHTML = matches.map((id,index) => `<div role="option" id="model-option-${index}" aria-selected="false">${esc(id)}</div>`).join('')
      || '<div class="muted">没有匹配项，可使用手动输入的模型 ID</div>';
    const bounds = form.querySelector('.modal-body').getBoundingClientRect();
    const field = model.getBoundingClientRect();
    const above = field.top - bounds.top;
    const below = bounds.bottom - field.bottom;
    list.classList.toggle('above', below < 220 && above > below);
    list.style.maxHeight = `${Math.min(210, Math.max(48, Math.max(above,below) - 10))}px`;
    list.hidden = false;
    list.scrollTop = 0;
    model.setAttribute('aria-expanded','true');
    const selected = matches.indexOf(model.value);
    if (selected >= 0) highlight(list.children[selected]);
  }

  function choose(item) {
    model.value = item.textContent;
    closeList();
    update();
  }

  toggle.onmousedown = list.onmousedown = event => event.preventDefault();
  toggle.onclick = () => {
    model.focus();
    if (list.hidden || filtered) openList();
    else closeList();
  };
  list.onclick = event => {
    const item = event.target.closest('[role=option]');
    if (item) choose(item);
  };
  model.onblur = closeList;
  model.oninput = () => openList(model.value.trim());
  model.onkeydown = event => {
    if (event.isComposing || !models.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const down = event.key === 'ArrowDown';
      if (list.hidden) openList();
      const next = down ? active?.nextElementSibling : active?.previousElementSibling;
      const item = next || (down ? list.firstElementChild : list.lastElementChild);
      if (item.matches('[role=option]')) highlight(item);
    } else if (event.key === 'Escape' && !list.hidden) {
      event.preventDefault();
      closeList();
    } else if (event.key === 'Enter' && active) {
      event.preventDefault();
      choose(active);
    }
  };

  function reset() {
    request?.abort();
    request = null;
    models = [];
    toggle.hidden = true;
    closeList();
    list.replaceChildren();
    setBusy(button, false);
    status.textContent = '手动填写模型 ID，或点击「拉取模型」请求列表。';
  }

  async function load() {
    if (engine.value !== 'remote' || dialogSignal.aborted) return;
    const settings = {endpoint:endpoint.value.trim(), key:key.value.trim()};
    request?.abort();
    request = new AbortController();
    const signal = AbortSignal.any([request.signal, dialogSignal]);
    status.textContent = '正在拉取模型…';
    setBusy(button, true);
    try {
      if (!await confirmAI(settings,'models',signal)) return reset();
      const ids = await AI.listModels(settings, signal);
      if (signal.aborted) return;
      models = ids;
      toggle.hidden = false;
      status.textContent = `已获取 ${ids.length} 个模型，输入关键词筛选。请选择支持对话的模型并测试连接。`;
    } catch (error) {
      if (!signal.aborted) status.textContent = `${error.message}，也可手动输入模型 ID。`;
    } finally {
      if (!signal.aborted) {
        setBusy(button, false);
        refreshConsent();
      }
    }
  }

  async function refreshConsent() {
    try { forget.hidden = !(await Store.aiConsents()).length; }
    catch (error) { if (!dialogSignal.aborted) report(error); }
  }

  forget.onclick = async () => {
    try {
      await Store.clearAiConsents();
      forget.hidden = true;
      notify('已清除域名授权记录，下次请求时将重新询问');
    } catch (error) { report(error); }
  };
  refreshConsent();
  reset();
  for (const field of [endpoint, key, ...engine]) field.addEventListener('input', reset);
  button.onclick = load;
}

function readSettings(values) {
  const remote = values.engine === 'remote';
  return { remote, endpoint:values.endpoint.trim(), model:values.model.trim(), key:remote ? values.key.trim() : '',
    rememberKey:!!values.rememberKey,
    autoTag:values.autoTag === 'off' ? 'off' : remote && values.autoTag === 'remote' ? 'remote' : 'local',
    prompt:values.prompt.trim() === AI.defaultPrompt ? '' : values.prompt.trim(), allowNewCategories:!!values.allowNewCategories,
    useFolderContext:remote && !!values.useFolderContext };
}

async function testConnection(value, button) {
  const form = button.form;
  const settings = readSettings(Object.fromEntries(new FormData(form)));
  const signal = controller.signal;
  const status = $('#test-status');
  status.textContent = '连接中…';
  $('#error').textContent = '';
  setBusy(button,true);
  try {
    if (!await confirmAI(settings,'test',signal)) { status.textContent = ''; return; }
    const forget = $('#forget-models');
    if (forget) forget.hidden = false;
    await AI.suggest(settings,[{ title:'示例网站',host:'example.com' }],['示例分类'],signal);
    status.textContent = '连接成功，模型返回格式正确';
  } catch (error) {
    status.textContent = '';
    if (!signal.aborted) report(error);
  } finally { setBusy(button,false); }
}

function startTagging(value, button, item) {
  const items = item ? [item] : selected.size ? selectedItems() : visible;
  if (!items.length) return notify('当前没有可打标的书签');
  const settings = {...config};
  const hasPending = items.some(record => !record.tags.length);
  const remote = settings.remote;
  const engine = remote ? `AI 模型 · ${settings.model}` : '本地规则 · 离线运行';
  const explanation = remote ? `将分批发送提示词、标题、域名和分类名称至 ${esc(AI.endpoint(settings).origin)}。可能产生模型调用费用。` : '尚未启用 AI 模型。当前按关键词匹配，可在 AI 设置中连接模型。';
  const form = show('AI 智能打标', `
    <div class="inline"><strong class="grow">${esc(engine)}</strong>${action('settings','AI 设置','settings','tool accent')}</div>
    <p class="hint">${explanation} 本次结果需预览确认后才会写入。</p>
    ${state.folderRules.size ? `<div class="muted">当前位置：${esc(selectedLocations().map(folder => folder.name).join('、'))}</div>` : ''}
    ${items.length > 1 ? `<label>按书签位置缩小范围${folderInput}</label>` : folderLine(items[0])}
    <label>打标范围<select name="scope" class="field"></select></label>
    ${remote ? `${folderContextOption(settings.useFolderContext, '仅本次任务')}
      <label>本次补充要求（可选）<textarea class="field" name="extraPrompt" rows="2" maxlength="1000" placeholder="例如：区分研发、测试和生产环境，保留项目英文名。"></textarea></label>
      <p class="muted">仅本次生效。${settings.allowNewCategories === false ? '只用已有分类' : '可建议新分类'}，标签自由生成。长期偏好可在「AI 设置 → 打标提示词」修改。</p>` : ''}
    ${check('追加标签（取消勾选将替换原标签）','keepTags',true)}
    ${check('保留已有分类，只为未分类书签分配分类','keepCategory',true)}
    ${remote ? check('为没有备注的书签生成简介','notes',true) : ''}`, {
    label: remote ? '开始 AI 打标' : '开始本地打标',
    async submit(values, fields, signal) {
      const matches = Core.folderMatcher(values.folderQuery || '');
      const targets = items.filter(record => matches(record.folder) && (values.scope !== 'pending' || !record.tags.length));
      if (!targets.length) throw new Error('此位置没有符合当前打标范围的书签');
      const task = {...settings,extraPrompt:values.extraPrompt,useFolderContext:!!values.useFolderContext};
      if (remote && !await confirmAI(task,'manual',signal,targets.length)) return;
      if (signal.aborted) return;
      await runTagging(targets, task, values);
    }
  });
  const scope = form.elements.scope;
  function updateRange(matches) {
    const filtered = items.filter(record => matches(record.folder));
    const pending = filtered.filter(record => !record.tags.length).length;
    const current = scope.value || (hasPending ? 'pending' : 'all');
    const allowPending = hasPending && items.some(record => record.tags.length);
    scope.innerHTML = (allowPending ? option('pending',`仅待打标 · ${pending} 个`,current) : '') +
      option('all',`${selected.size || item ? '已选择' : '当前结果'} · ${filtered.length} 个`,current);
  }
  if (items.length > 1) bindFolderSearch(form,updateRange);
  else updateRange(() => true);
}

async function runTagging(items, settings, options) {
  show('正在生成标签', '<p id="progress"></p><progress value="0"></progress><p class="muted">请保持管理页打开。取消后不会修改书签。</p>', {extra: '<span></span>', cancel:'取消任务'});
  const signal = controller.signal;
  const proposals = [];
  const existing = [...library.categories];
  const names = new Set(existing);
  const preferredTag = Core.tagSpelling(library.items);
  const context = settings.useFolderContext ? AI.folderContext(items) : null;
  const size = settings.remote ? 8 : 100;
  let warning = '';
  for (let offset = 0; offset < items.length; offset += size) {
    if (signal.aborted) return;
    const batch = items.slice(offset, offset + size);
    $('#progress').textContent = `已处理 ${offset} / ${items.length} 个书签`;
    $('progress').value = offset / items.length;
    try {
      const answers = settings.remote ? await AI.suggest(settings,batch,[...names],signal,context) : batch.map(item => Core.localSuggestion(item,existing));
      batch.forEach((item, index) => {
        const answer = answers[index];
        const category = (options.keepCategory && item.category) || answer.category || item.category;
        if (category) names.add(category);
        proposals.push({ item, tags: Core.mergeTags(options.keepTags ? item.tags : [], answer.tags.map(preferredTag)),
          category, hasSuggestion: answer.tags.length > 0,
          note: options.notes && !item.note ? answer.note : '' });
      });
    } catch (error) {
      if (signal.aborted) return;
      warning = error.message;
      break;
    }
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  if (signal.aborted) return;
  if (!proposals.length) return show('打标失败',`<p class="hint">${esc(warning)}。书签未修改。</p>`,{extra:action('settings','AI 设置','settings')});
  preview(proposals, warning, existing);
}

function preview(proposals, warning, existing) {
  const names = new Set([...existing, ...proposals.map(entry => entry.category).filter(Boolean)]);
  const known = new Map(existing.map(name => [Core.nameKey(name),name]));
  const body = `${warning ? `<p class="hint">后续批次未完成：${esc(warning)}。仅显示成功的结果。</p>` : ''}
    <p class="hint">左侧可选已有分类或输入新名称，留空为未分类。右侧标签用逗号分隔。只有勾选并应用的结果才会创建新分类。</p>
    <datalist id="preview-categories">${[...names].map(name => `<option value="${esc(name)}"></option>`).join('')}</datalist>
    <div class="preview-tools">${folderInput}<div class="inline">${check('全选当前结果','toggle',true)}<span class="grow"></span><span class="muted" id="preview-count" aria-live="polite"></span></div></div>
    ${proposals.map(({item,tags,category,note,hasSuggestion}, index) => `<div class="preview stack" data-index="${index}">
      <div class="row">${check('','apply',hasSuggestion)}${siteIcon(item)}${details(item)}<span class="new-category" hidden>新分类</span></div>
      ${hasSuggestion ? '' : '<span class="muted">未提取到可靠标签，默认跳过。可手动补充后勾选。</span>'}
      <div class="row"><input aria-label="分类" class="field" name="category" list="preview-categories" maxlength="40" placeholder="未分类" value="${esc(category)}">
        <textarea aria-label="标签" class="field" rows="1" name="tags" placeholder="输入标签，用逗号分隔">${esc(tags.join('，'))}</textarea></div>
      ${note ? `<input class="field" name="note" aria-label="简介" value="${esc(note)}">` : ''}</div>`).join('')}`;
  const form = show(`打标预览 · ${proposals.length} 个书签`,body, {
    label: '应用所选', wide: true,
    async submit() {
      const edits = chosenRows().map(row => {
        const {item} = proposals[row.dataset.index];
        const tags = Core.tags(row.querySelector('[name=tags]').value);
        if (!tags.length) throw new Error('请为勾选的书签填写标签');
        const category = row.querySelector('[name=category]').value.trim();
        if (category && !existing.includes(category) && (!Core.validName(category) || category === '未分类')) {
          throw new Error('分类名最多 40 字，不能以 # 开头或包含分隔符。设为未分类时请清空名称。');
        }
        const note = row.querySelector('[name=note]')?.value.trim();
        return {item, values:{tags, category, ...(note && {note})}};
      });
      if (!edits.length) throw new Error('请至少选择一个书签');
      await Store.change(async data => {
        const latest = await Store.load(data);
        const byId = new Map(latest.items.map(item => [item.id,item]));
        const available = new Map(data.categories.map(name => [Core.nameKey(name),name]));
        for (const {item, values} of edits) {
          const current = byId.get(item.id);
          const key = Core.nameKey(values.category);
          if (current?.url !== item.url || current.parentId !== item.parentId || current.folder !== item.folder || current.title !== item.title || current.note !== item.note || current.category !== item.category || JSON.stringify(current.tags) !== JSON.stringify(item.tags) || (known.has(key) && !available.has(key))) {
            throw new Error('部分书签或分类已变化，请重新打标');
          }
          if (values.category && !available.has(key)) {
            data.categories.push(values.category);
            available.set(key,values.category);
          }
          if (!data.categories.includes(values.category)) values.category = available.get(key) || '';
          Store.patch(data,item.id,values);
        }
      });
      await done(`已为 ${edits.length} 个书签更新标签`);
    }
  });
  const toggle = form.elements.toggle;
  const rows = $$('.preview');
  const currentRows = () => rows.filter(row => !row.hidden);
  const chosenRows = () => currentRows().filter(row => row.querySelector('[name=apply]').checked);
  function updateCount() {
    const total = currentRows().length;
    const chosen = chosenRows();
    const count = chosen.length;
    const added = new Set(chosen.map(row => row.dataset.newCategory).filter(Boolean));
    toggle.disabled = !total;
    toggle.checked = total > 0 && count === total;
    toggle.indeterminate = count > 0 && count < total;
    $('#preview-count').textContent = total ? `匹配 ${total} 个，应用 ${count} 个${added.size ? ` · 新增 ${added.size} 个分类` : ''}` : '没有匹配此位置的书签';
  }
  function markCategory(row) {
    const key = Core.nameKey(row.querySelector('[name=category]').value);
    row.dataset.newCategory = known.has(key) ? '' : key;
    row.querySelector('.new-category').hidden = !row.dataset.newCategory;
  }
  rows.forEach(markCategory);
  form.oninput = event => {
    if (event.target.name !== 'category') return;
    markCategory(event.target.closest('.preview'));
    updateCount();
  };
  bindFolderSearch(form, matches => {
    rows.forEach((row,index) => { row.hidden = !matches(proposals[index].item.folder); });
    updateCount();
  });
  form.onchange = event => {
    if (event.target === toggle) currentRows().forEach(row => {row.querySelector('[name=apply]').checked = toggle.checked;});
    updateCount();
  };
}

async function manageTabs() {
  if (!Store.native) return show('标签页管理','<p class="hint">当前是网页演示。加载为浏览器扩展后，可以将当前窗口的网页保存为书签或关闭重复标签页。</p>');
  if (!await chrome.permissions.request({permissions:['tabs']})) throw new Error('需要标签页访问权限才能查看和关闭标签页');
  const current = await chrome.tabs.getCurrent();
  const tabs = (await chrome.tabs.query({windowId:current.windowId})).filter(tab => tab.id !== current.id && !tab.pinned && tab.url && !tab.url.startsWith(chrome.runtime.getURL('')));
  if (!tabs.length) return show('标签页管理','<p class="muted">当前窗口没有可关闭的标签页。已排除固定标签页和插件页面。</p>');
  const form = show('标签页管理', `
    <p class="hint">点击书签图标收藏网页。仅在本机查看当前窗口的标题和网址，排除固定标签页和本插件。关闭标签页不会删除书签。</p>
    <input class="field" name="query" placeholder="搜索标签页标题或网址…">
    <div class="inline">${check('全选搜索结果','toggle')}<span class="grow"></span><button class="tool accent" id="dupe-tabs" type="button">选中多余重复页</button></div>
    <div class="tab-scroll">${tabs.map(tab => `<div class="row">${check('','tabs',false,tab.id)}${details({...tab,host:tab.url})}${tab.audible ? '<span class="muted">播放中</span>' : ''}${Core.safeUrl(tab.url) ? small('save-tab','添加为书签','bookmark',tab.id) : ''}</div>`).join('')}</div>`, {
    label:'关闭所选', wide:true,
    submit(values, fields) {
      const ids = new Set(fields.getAll('tabs'));
      const chosen = tabs.filter(tab => ids.has(String(tab.id)));
      if (!chosen.length) throw new Error('请先选择标签页');
      show(`关闭 ${chosen.length} 个标签页？`, `<p class="hint">未保存的表单或编辑内容可能丢失。关闭后无法通过书签回收站恢复。</p><div>${chosen.map(tab => `<div class="row">${details(tab)}</div>`).join('')}</div>`, {
        label:`关闭 ${chosen.length} 个标签页`,danger:true,
        async submit() {
          let count = 0;
          for (const tab of chosen) {
            try {
              const latest = await chrome.tabs.get(tab.id);
              if (latest.pinned || latest.windowId !== current.windowId || latest.url !== tab.url || latest.pendingUrl) continue;
              await chrome.tabs.remove(tab.id);
              count++;
            } catch { continue; }
          }
          modal.close();
          notify(`已请求关闭 ${count} 个标签页，跳过 ${chosen.length-count} 个`);
        }
      });
    }
  });
  form.querySelectorAll('[data-action="save-tab"]').forEach(button => {
    button.onclick = event => {
      event.stopPropagation();
      const tab = tabs.find(entry => entry.id === Number(button.dataset.value));
      editBookmark(null, tab);
    };
  });
  const boxes = $$('[name=tabs]');
  const toggle = form.elements.toggle;
  form.elements.query.oninput = event => {
    toggle.checked = false;
    boxes.forEach((box,index) => {
      const tab = tabs[index];
      box.checked = false;
      box.closest('.row').hidden = !`${tab.title} ${tab.url}`.toLowerCase().includes(event.target.value.toLowerCase());
    });
  };
  toggle.onchange = () => boxes.forEach(box => {box.checked = toggle.checked && !box.closest('.row').hidden;});
  $('#dupe-tabs').onclick = () => {
    const seen = new Set();
    toggle.checked = false;
    boxes.forEach((box,index) => {
      if (box.closest('.row').hidden) return;
      box.checked = seen.has(tabs[index].url);
      seen.add(tabs[index].url);
    });
    if (!boxes.some(box => box.checked)) notify('没有发现相同网址的标签页');
  };
}

Object.assign(actions, {settings:aiSettings, test:testConnection, ai:startTagging, tabs:manageTabs});
