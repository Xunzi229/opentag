function folderContextOption(enabled, scope) {
  return `<div>${check(t('folderContextLabel'),'useFolderContext',enabled)}
    <p class="muted">${esc(t('folderContextDesc', { scope }))}</p></div>`;
}

function aiSettings(initialSection, resumeTagging) {
  const section = ['general', 'ai', 'quick', 'backup'].includes(initialSection) ? initialSection : 'ai';
  const setupAI = initialSection === 'setupAI';
  const local = !config.remote && !setupAI;
  const automatic = config.autoTag || (config.remote ? 'remote' : 'local');
  const currentLang = I18n.pref();
  const currentTheme = Store.themePref();
  const form = show(t('settings'), `
    <div class="settings-layout">
      <div class="settings-menu" role="tablist" aria-label="${esc(t('settingsCategoryAria'))}">
        <button type="button" class="${section === 'general' ? 'active' : ''}" role="tab" aria-selected="${section === 'general'}" aria-controls="settings-section-general" data-section="general">${icon('globe',16)}<span>${esc(t('menuGeneral'))}</span></button>
        <button type="button" class="${section === 'ai' ? 'active' : ''}" role="tab" aria-selected="${section === 'ai'}" aria-controls="settings-section-ai" data-section="ai">${icon('sparkles',16)}<span>${esc(t('menuAi'))}</span></button>
        <button type="button" class="${section === 'quick' ? 'active' : ''}" role="tab" aria-selected="${section === 'quick'}" aria-controls="settings-section-quick" data-section="quick">${icon('keyboard',16)}<span>${esc(t('menuQuick'))}</span><span class="mode" id="settings-shortcut-badge" hidden></span></button>
        <button type="button" class="${section === 'backup' ? 'active' : ''}" role="tab" aria-selected="${section === 'backup'}" aria-controls="settings-section-backup" data-section="backup">${icon('download',16)}<span>${esc(t('menuBackup'))}</span></button>
      </div>
      <div class="settings-content">
        <div id="settings-section-general" class="stack" ${section === 'general' ? '' : 'hidden'}>
          <label>${esc(t('themeLabel'))}</label>
          <div class="segments" id="theme-options" role="radiogroup" aria-label="${esc(t('themeLabel'))}">
            <button type="button" class="${currentTheme === 'auto' ? 'active' : ''}" aria-pressed="${currentTheme === 'auto'}" data-theme="auto">${esc(t('themeAuto'))}</button>
            <button type="button" class="${currentTheme === 'light' ? 'active' : ''}" aria-pressed="${currentTheme === 'light'}" data-theme="light">${esc(t('themeLight'))}</button>
            <button type="button" class="${currentTheme === 'dark' ? 'active' : ''}" aria-pressed="${currentTheme === 'dark'}" data-theme="dark">${esc(t('themeDark'))}</button>
          </div>
          <p class="muted">${esc(t('themeHint'))}</p>
          <label>${esc(t('languageLabel'))}</label>
          <div class="segments" id="language-options" role="radiogroup" aria-label="${esc(t('languageLabel'))}">
            <button type="button" class="${currentLang === 'auto' ? 'active' : ''}" aria-pressed="${currentLang === 'auto'}" data-lang="auto">${esc(t('langAuto'))}</button>
            <button type="button" class="${currentLang === 'zh' ? 'active' : ''}" aria-pressed="${currentLang === 'zh'}" data-lang="zh">${esc(t('langZh'))}</button>
            <button type="button" class="${currentLang === 'en' ? 'active' : ''}" aria-pressed="${currentLang === 'en'}" data-lang="en">${esc(t('langEn'))}</button>
          </div>
          <p class="muted">${esc(t('languageHint'))}</p>
          <div class="settings-version">
            <span>${esc(t('versionLabel'))}</span>
            <span class="mode">OpenTag v${esc(Store.version)}</span>
          </div>
        </div>
        <div id="settings-section-ai" class="stack" ${section === 'ai' ? '' : 'hidden'}>
          <div class="segments" id="settings-tabs">
            <button type="button" class="active" aria-pressed="true" aria-controls="connection">${icon('settings',16)}${esc(t('tabConnection'))}</button>
            <button type="button" aria-pressed="false" aria-controls="prompt-options">${icon('sparkles',16)}${esc(t('tabPrompt'))}</button>
            <button type="button" aria-pressed="false" aria-controls="automatic">${icon('tags',16)}${esc(t('tabAuto'))}</button>
          </div>
          <div id="connection" class="stack">
          <div class="mode-options">
            <label><input type="radio" name="engine" value="local" ${local ? 'checked' : ''}>${esc(t('engineLocal'))}</label>
            <label><input type="radio" name="engine" value="remote" ${local ? '' : 'checked'}>
              <span class="ai-option">${esc(t('engineRemote'))}
                <span class="ai-recommended">${icon('sparkles',13)}${esc(t('aiRecommended'))}</span>
              </span>
            </label>
          </div>
          <div class="stack" id="remote" ${local ? 'hidden' : ''}>
            ${input(t('apiEndpointLabel'),'endpoint',config.endpoint,'placeholder="https://api.example.com/v1" autocomplete="off"')}
            ${input(t('apiKeyLabel'),'key','',`type="password" placeholder="${esc(t('apiKeyPlaceholder'))}" autocomplete="off"`)}
            ${Store.native ? check(t('rememberKeyLabel'),'rememberKey',config.key && !config.sessionKeyId) : ''}
            ${config.keyUnavailable ? `<p class="hint">${esc(t('keyUnavailableHint'))}</p>` : ''}
            <div>
              <label for="model-id">${esc(t('modelNameLabel'))}</label>
              <div class="model-picker">
                <div class="model-combo grow">
                  <input class="field" id="model-id" name="model" value="${esc(config.model)}" placeholder="${esc(t('modelPlaceholder'))}" autocomplete="off" aria-describedby="model-status" role="combobox" aria-autocomplete="list" aria-controls="model-list" aria-expanded="false">
                  <button type="button" class="icon-btn" id="toggle-models" aria-label="${esc(t('toggleModelsAria'))}" aria-controls="model-list" tabindex="-1" hidden>${icon('chevron-down',17)}</button>
                  <div id="model-list" role="listbox" aria-label="${esc(t('availableModelsAria'))}" hidden></div>
                </div>
                <button type="button" class="btn secondary" id="fetch-models">${icon('rotate-ccw',16)}${esc(t('fetchModels'))}</button>
              </div>
              <p class="muted" id="model-status" role="status"></p>
              <button type="button" class="accent" id="forget-models" hidden>${esc(t('forgetConsent'))}</button>
            </div>
            <p class="muted">${esc(Store.native ? t('endpointHelpNative') : t('endpointHelpDemo'))}</p>
            <div class="inline">${action('test',t('testConnection'),'link-2')}<span id="test-status" class="muted"></span></div>
          </div>
          <p class="hint" id="privacy"></p>
          ${Store.native ? `<div>${check(t('capturePageLabel'),'capturePage',config.capturePage !== false)}
            <p class="muted">${esc(t('capturePageHelp'))}</p></div>` : ''}
          <a class="muted accent" href="docs/privacy.html" target="_blank" rel="noopener noreferrer">${esc(t('privacyPolicyLink'))}</a>
          </div>
          <div id="prompt-options" class="stack" hidden>
            <p class="hint">${esc(t('promptIntroHint'))}</p>
            ${folderContextOption(config.useFolderContext, t('folderContextScopeAll'))}
            <div class="inline"><label for="prompt" class="grow">${esc(t('defaultPromptLabel'))}</label><button type="button" class="tool accent" id="reset-prompt">${icon('rotate-ccw',15)}${esc(t('restoreDefault'))}</button></div>
            <textarea class="field prompt-text" id="prompt" name="prompt" rows="10" maxlength="4000" placeholder="${esc(t('promptPlaceholder'))}">${esc(AI.effectivePrompt(config.prompt))}</textarea>
            <p class="muted">${esc(t('promptHelp'))}</p>
            ${check(t('allowNewCategories'),'allowNewCategories',config.allowNewCategories !== false)}
            <p class="hint">${esc(t('allowNewCategoriesHint'))}</p>
          </div>
          <div id="automatic" class="stack" hidden>
            <label>${esc(t('onNewBookmark'))}<select class="field" name="autoTag" ${Store.native ? '' : 'disabled'}>
              ${option('local',t('autoLocal'),automatic)}
              ${option('remote',t('autoRemote'),automatic)}
              ${option('off',t('autoOff'),automatic)}
            </select></label>
            <p class="hint" id="auto-info" aria-live="polite"></p>
            <p class="muted">${esc(t('autoDesc'))}</p>
            <p class="muted" id="auto-status"></p>
          </div>
        </div>
        <div id="settings-section-quick" class="stack" ${section === 'quick' ? '' : 'hidden'}>
          ${ShortcutSettings.html()}
        </div>
        <div id="settings-section-backup" class="stack" ${section === 'backup' ? '' : 'hidden'}>
          <section class="shortcut-group">
            <div class="shortcut-group-title">
              <strong>${icon('download',17)}${esc(t('backupExportTitle'))}</strong>
              <p class="shortcut-group-desc">${esc(t('backupExportDesc'))}</p>
            </div>
            <div><button type="button" class="btn primary compact" id="backup-export">${icon('download',15)}${esc(t('backupExportBtn'))}</button></div>
          </section>
          <section class="shortcut-group">
            <div class="shortcut-group-title">
              <strong>${icon('upload',17)}${esc(t('backupImportTitle'))}</strong>
              <p class="shortcut-group-desc">${esc(t('backupImportDesc'))}</p>
            </div>
            <div>
              <button type="button" class="btn secondary compact" id="backup-import">${icon('upload',15)}${esc(t('backupImportBtn'))}</button>
              <input type="file" id="backup-file" accept=".otbak" hidden>
            </div>
          </section>
          <p class="muted">${esc(t('backupNoKeyNote'))}</p>
        </div>
      </div>
    </div>`, {
    label: t(resumeTagging ? 'tagSaveReturn' : 'saveSettings'), cancel: t('close'), wide:true,
    async submit(values, fields, signal) {
      const settings = readSettings(values);
      if (settings.remote && config.keyUnavailable && !settings.key && settings.endpoint === config.endpoint) {
        throw new Error(t('keyReenterError'));
      }
      if (settings.autoTag === 'remote') {
        if (!await confirmAI(settings,'auto',signal)) return;
        settings.autoApproved = crypto.randomUUID();
        settings.autoApprovedAt = Date.now();
      } else if (settings.remote) AI.endpoint(settings);
      if (signal.aborted) return;
      await Store.settings(settings);
      await refresh();
      if (resumeTagging && !signal.aborted) return resumeTagging();
      if (!settings.remote) form.elements.key.value = '';
      const forget = $('#forget-models');
      if (forget) forget.hidden = !(await Store.aiConsents()).length;
      notify(t('savedSuccess'));
    }
  });
  modal.classList.add('settings-dialog');
  form.elements.key.value = config.key || '';
  let lastRemote = !local;
  function update() {
    const remote = form.elements.engine.value === 'remote';
    const context = remote && form.elements.useFolderContext.checked;
    const auto = form.elements.autoTag;
    auto.querySelector('[value=remote]').disabled = !remote;
    if (remote !== lastRemote) {
      if (remote && auto.value === 'local') auto.value = 'remote';
      else if (!remote && auto.value === 'remote') auto.value = 'local';
      lastRemote = remote;
    }
    if (!remote && auto.value === 'remote') auto.value = 'local';
    const hints = {
      local: t('autoHintLocal') + (remote ? '' : t('autoHintNeedRemote')),
      remote: t('autoHintRemote', { extra: context ? t('autoHintRemoteFolder') : '' }),
      off: t('autoHintOff')
    };
    $('#auto-info').textContent = Store.native ? hints[auto.value] : t('autoHintDemo');
    $('#remote').hidden = !remote;
    $('#privacy').textContent = remote ? t('privacyRemote', { folder: context ? t('privacyFolderYes') : t('privacyFolderNo') }) : t('privacyLocal');
    $('#test-status').textContent = '';
  }
  form.oninput = event => {
    if (event.target.closest('#settings-section-quick') || event.target.closest('#settings-section-general') || event.target.closest('#settings-section-backup')) return;
    update();
  };
  const exportBtn = $('#backup-export');
  const importBtn = $('#backup-import');
  const backupFile = $('#backup-file');
  exportBtn.onclick = async () => {
    setBusy(exportBtn, true);
    try {
      const { bytes, filename, summary } = await Store.exportBackup();
      const blob = new Blob([bytes], { type: 'application/octet-stream' });
      const href = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = href;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
      notify(t('backupExported', summary));
    } catch (error) { report(error); }
    finally { setBusy(exportBtn, false); }
  };
  importBtn.onclick = () => {
    backupFile.value = '';
    backupFile.click();
  };
  backupFile.onchange = async () => {
    const file = backupFile.files?.[0];
    backupFile.value = '';
    if (!file) return;
    setBusy(importBtn, true);
    try {
      const { payload, summary } = await Store.parseBackup(file);
      const exportedTime = summary.exportedAt ? new Date(summary.exportedAt).toLocaleString(I18n.locale()) : '-';
      show(t('backupConfirmTitle'), `
        <div class="hint">${esc(t('backupFileMeta', { time: exportedTime, version: summary.appVersion || '-' }))}<br>${esc(t('backupSummaryLine', summary))}</div>
        <div class="mode-options">
          <label><input type="radio" name="backupMode" value="merge" checked>${esc(t('backupModeMerge'))}</label>
          <label><input type="radio" name="backupMode" value="replace">${esc(t('backupModeReplace'))}</label>
        </div>
        ${check(t('backupRestoreSettings'), 'restoreSettings', true)}
        ${summary.bin ? check(t('backupRestoreBin'), 'restoreBin', true) : ''}
        <p class="muted">${esc(t('backupNoKeyNote'))}</p>`, {
        label: t('backupApplyBtn'),
        async submit(values) {
          const outcome = await Store.importBackup(payload, {
            mode: values.backupMode,
            includeSettings: Boolean(values.restoreSettings),
            includeBin: Boolean(values.restoreBin)
          });
          if (outcome.settingsRestored) {
            state.layout = localStorage.getItem('layout') === 'list' ? 'list' : 'grid';
            I18n.apply();
            if (typeof QuickSearch !== 'undefined') {
              if (QuickSearch.applyI18n) QuickSearch.applyI18n();
              if (QuickSearch.applyOpacity) Store.quickOpacity().then(QuickSearch.applyOpacity);
            }
            if (typeof ShortcutSettings !== 'undefined' && ShortcutSettings.refresh) ShortcutSettings.refresh();
          }
          modal.close();
          await refresh();
          notify(outcome.unmatched ? t('backupImportedUnmatched', outcome) : t('backupImported', outcome));
        }
      });
    } catch (error) { report(error); }
    finally { setBusy(importBtn, false); }
  };
  for (const btn of $$('#theme-options button')) {
    btn.onclick = async () => {
      const next = btn.dataset.theme;
      await Store.theme(next);
      for (const choice of $$('#theme-options button')) {
        const active = choice === btn;
        choice.classList.toggle('active', active);
        choice.setAttribute('aria-pressed', String(active));
      }
      if (typeof QuickSearch !== 'undefined' && QuickSearch.applyOpacity) Store.quickOpacity().then(QuickSearch.applyOpacity);
      if (typeof ShortcutSettings !== 'undefined' && ShortcutSettings.refreshOpacityPreview) ShortcutSettings.refreshOpacityPreview();
    };
  }
  for (const btn of $$('#language-options button')) {
    btn.onclick = async () => {
      const next = btn.dataset.lang;
      if (next === I18n.pref()) return;
      await Store.language(next);
      I18n.apply();
      if (typeof QuickSearch !== 'undefined' && QuickSearch.applyI18n) QuickSearch.applyI18n();
      if (typeof ShortcutSettings !== 'undefined' && ShortcutSettings.refresh) ShortcutSettings.refresh();
      renderNav();
      render();
      aiSettings('general', resumeTagging);
    };
  }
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
      status.textContent = lastAutoTag ? t('lastAutoTag', { time: new Date(lastAutoTag.time).toLocaleString(I18n.locale()), message: lastAutoTag.message }) : t('noAutoTagRecord');
    }
  };
  $('#reset-prompt').onclick = () => {
    form.elements.prompt.value = AI.defaultPrompt;
    update();
    form.elements.prompt.focus();
  };
  form.elements.endpoint.addEventListener('input', () => {
    form.elements.useFolderContext.checked = false;
    if (form.elements.key.value) notify(t('endpointChangedClearKey'));
    form.elements.key.value = '';
    if (Store.native) form.elements.rememberKey.checked = false;
  });
  bindModelPicker(form, controller.signal, update);
  ShortcutSettings.mount(controller.signal);
  update();
  if (setupAI) (config.keyUnavailable ? form.elements.key : form.elements.endpoint).focus();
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
      || `<div class="muted">${esc(t('noModelMatch'))}</div>`;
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
    status.textContent = t('modelStatusDefault');
  }

  async function load() {
    if (engine.value !== 'remote' || dialogSignal.aborted) return;
    const settings = {endpoint:endpoint.value.trim(), key:key.value.trim()};
    request?.abort();
    request = new AbortController();
    const signal = AbortSignal.any([request.signal, dialogSignal]);
    status.textContent = t('connecting');
    setBusy(button, true);
    try {
      if (!await confirmAI(settings,'models',signal)) return reset();
      const ids = await AI.listModels(settings, signal);
      if (signal.aborted) return;
      models = ids;
      toggle.hidden = false;
      status.textContent = t('modelsFetched', { count: ids.length });
    } catch (error) {
      if (!signal.aborted) status.textContent = t('modelsFetchFailed', { message: error.message });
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
      notify(t('consentCleared'));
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
    capturePage:!!values.capturePage,
    autoTag:values.autoTag === 'off' ? 'off' : remote && values.autoTag === 'remote' ? 'remote' : 'local',
    prompt:AI.isDefaultPrompt(values.prompt) ? '' : values.prompt.trim(), allowNewCategories:!!values.allowNewCategories,
    useFolderContext:remote && !!values.useFolderContext };
}

async function testConnection(value, button) {
  const form = button.form;
  const settings = readSettings(Object.fromEntries(new FormData(form)));
  const signal = controller.signal;
  const status = $('#test-status');
  status.textContent = t('connecting');
  $('#error').textContent = '';
  setBusy(button,true);
  try {
    if (!await confirmAI(settings,'test',signal)) { status.textContent = ''; return; }
    const forget = $('#forget-models');
    if (forget) forget.hidden = false;
    await AI.suggest(settings,[{ title:'Example Site',host:'example.com' }],['Example'],signal);
    status.textContent = t('connectionSuccess');
  } catch (error) {
    status.textContent = '';
    if (!signal.aborted) report(error);
  } finally { setBusy(button,false); }
}

function taggingComparison(item, local, ai) {
  function result(label, suggestion, style) {
    const category = I18n.cat(suggestion.category) || t('uncategorized');
    return `<div class="${style}">
      <strong>${esc(t(label))}</strong> · ${esc(category)}
      <div class="inline">${suggestion.tags.map(tag => `<span class="chip">#${esc(tag)}</span>`).join('')}</div>
      ${suggestion.note ? `<p>${esc(suggestion.note)}</p>` : ''}
    </div>`;
  }
  return `<div class="preview stack tag-comparison">
    <div class="row">${siteIcon(item)}${details(item)}</div>
    ${result('tagLocalResult', local, 'muted')}
    ${result('tagAiResult', ai, 'hint')}
  </div>`;
}

function taggingExample() {
  const item = {title:'GitHub - microsoft/playwright', host:'github.com'};
  const local = Core.localSuggestion(item, Core.categories);
  return `<details class="hint tag-example"><summary class="accent">${esc(t('aiExample'))}</summary>
    <p>${esc(t('aiExampleHint'))}</p>
    ${taggingComparison(item, local, {category:local.category, tags:Core.tags(t('aiExampleTags')), note:t('aiExampleNote')})}</details>`;
}

function startTagging(items, selectedOnly, draft = {}) {
  if (!items.length) return notify(t('noBookmarksToTag'));
  const settings = {...config};
  const hasPending = items.some(record => !record.tags.length);
  const remote = settings.remote && !settings.keyUnavailable && !!settings.endpoint && !!settings.model;
  const engine = remote ? t('engineRemoteLabel', { model: settings.model }) : t('engineLocalLabel');
  const explanation = remote ? t('tagExplainRemote', { origin: AI.endpoint(settings).origin }) : t('tagExplainLocal');
  const notice = esc(t('tagPreviewNotice', { explanation }));
  const configure = `<button type="button" id="tag-settings" class="${remote ? 'tool accent' : 'btn primary compact'}">
    ${icon('settings')}${esc(t(remote ? 'settings' : settings.keyUnavailable ? 'aiReconnectButton' : 'aiSetupButton'))}</button>`;
  const form = show(t('aiTagging'), `
    ${remote ? `
      <div class="inline tag-model"><strong class="grow">${esc(engine)}</strong>${configure}</div>
      <p class="hint">${notice}</p>` : `
      <div class="ai-setup">
        <div>
          <strong>${icon('sparkles',18)}${esc(t(settings.keyUnavailable ? 'modeKeyMissing' : 'aiSetupTitle'))}</strong>
          <p>${esc(t(settings.keyUnavailable ? 'keyUnavailableHint' : 'aiSetupHint'))}</p>
        </div>
        ${configure}
      </div>
      ${taggingExample()}
      <div><strong>${esc(engine)}</strong><p class="muted">${notice}</p></div>`}
    ${state.folderRules.size ? `<div class="muted">${esc(t('currentLocation', { locations: selectedLocations().map(folder => folder.name).join(I18n.isEn() ? ', ' : '、') }))}</div>` : ''}
    <div class="stack field-pair">
      ${items.length > 1 ? `<label>${esc(t('narrowByFolder'))}${folderInput()}</label>` : folderLine(items[0])}
      <label>${esc(t('tagScope'))}<select name="scope" class="field"></select></label>
    </div>
    ${remote ? `${folderContextOption(draft.useFolderContext ?? settings.useFolderContext, t('folderContextScopeTask'))}
      <div class="tag-prompt">
        <label>${esc(t('extraPromptLabel'))}<textarea class="field" name="extraPrompt" rows="2" maxlength="1000" placeholder="${esc(t('extraPromptPlaceholder'))}">${esc(draft.extraPrompt)}</textarea></label>
        <p class="muted">${esc(t('extraPromptHint', { policy: settings.allowNewCategories === false ? t('existingCategoriesOnly') : t('canSuggestCategories') }))}</p>
      </div>` : ''}
    <div class="mode-options">
      ${check(t('keepTagsLabel'),'keepTags',draft.keepTags ?? true)}
      ${check(t('keepCategoryLabel'),'keepCategory',draft.keepCategory ?? true)}
      ${remote ? check(t('generateNotesLabel'),'notes',draft.notes ?? true) : ''}
    </div>`, {
    label: remote ? t('startAiTagging') : t('startLocalTagging'),
    extra: remote ? '<button type="button" class="btn secondary accent" id="try-ai"></button><span class="grow"></span>' : '',
    async submit(values, fields, signal) {
      if (!targets.length) throw new Error(t('noTargetsInScope'));
      const task = taskSettings(values);
      if (remote && !await confirmAI(task,'manual',signal,targets.length)) return;
      await runTagging(targets, task, values);
    }
  });
  const {scope, folderQuery} = form.elements;
  const trial = $('#try-ai');
  let targets;
  function currentOptions() {
    const values = Object.fromEntries(new FormData(form));
    for (const field of form.querySelectorAll('[type=checkbox]')) values[field.name] = field.checked;
    return values;
  }
  $('#tag-settings').onclick = () => {
    const values = currentOptions();
    aiSettings(remote ? 'ai' : 'setupAI', () => startTagging(items,selectedOnly,values));
  };
  function taskSettings(values) {
    return {...settings,remote,extraPrompt:values.extraPrompt,useFolderContext:!!values.useFolderContext};
  }
  function updateRange(matches) {
    const filtered = items.filter(record => matches(record.folder));
    const pending = filtered.filter(record => !record.tags.length);
    const current = scope.value || draft.scope || (hasPending ? 'pending' : 'all');
    const allowPending = hasPending && items.some(record => record.tags.length);
    scope.innerHTML = (allowPending ? option('pending',t('scopePendingOnly', { count: pending.length }),current) : '') +
      option('all',t(selectedOnly ? 'scopeSelected' : 'scopeCurrent', { count: filtered.length }),current);
    scope.onchange = () => {
      targets = scope.value === 'pending' ? pending : filtered;
      if (trial) {
        trial.disabled = !targets.length;
        trial.textContent = t('tagTry', {count:Math.min(3,targets.length)});
      }
    };
    scope.onchange();
  }
  if (folderQuery) {
    folderQuery.value = draft.folderQuery || '';
    bindFolderSearch(form,updateRange);
  } else updateRange(() => true);
  if (trial) trial.onclick = () => {
    const values = currentOptions();
    tryTagging(targets,taskSettings(values),values,() => startTagging(items,selectedOnly,values));
  };
}

async function tryTagging(items, settings, options, back) {
  const sample = items.slice(0,3);
  const titles = sample.map(item => item.title || item.host).join(' · ');
  let signal = controller.signal;
  try {
    if (!await confirmAI(settings,'trial',signal,sample.length,titles)) return;
    show(t('aiTagging'), `<p>${esc(t('generatingTags'))}</p><progress></progress>`, {extra:'<span></span>',cancel:t('cancelTask')});
    signal = controller.signal;
    const answers = await AI.suggest(settings,sample,library.categories,signal);
    if (signal.aborted) return;
    const learn = Core.learningIndex(library.items);
    const remaining = items.length - sample.length;
    show(t('aiTagging'), `
      <p class="hint">${esc(t('tagTrialResult',{count:sample.length,total:items.length}))}</p>
      ${sample.map((item,i) => taggingComparison(item,Core.localSuggestion(item,library.categories,learn),answers[i])).join('')}`, {
      wide:true, label:remaining ? t('tagContinue',{total:items.length}) : t('tagReview'),
      extra:`<button type="button" class="tool accent" id="tag-back">${esc(t('tagBack'))}</button><span class="grow"></span>`,
      async submit(_, fields, signal) {
        if (remaining && !await confirmAI(settings,'manual',signal,remaining)) return;
        await runTagging(items,settings,options,answers);
      }
    });
    $('#tag-back').onclick = back;
  } catch (error) {
    if (signal.aborted) return;
    back();
    report(error);
  }
}

async function runTagging(items, settings, options, trialAnswers) {
  show(t('generatingTags'), `<p id="progress"></p><progress value="0"></progress><p class="muted">${esc(t('keepOpenHint'))}</p>`, {extra: '<span></span>', cancel:t('cancelTask')});
  const signal = controller.signal;
  const proposals = [];
  const existing = [...library.categories];
  const names = new Set(existing);
  const preferredTag = Core.tagSpelling(library.items);
  const context = settings.useFolderContext ? AI.folderContext(items) : null;
  const localIndex = settings.remote ? null : Core.learningIndex(library.items);
  const size = settings.remote ? 8 : 100;
  let warning = '';
  for (let offset = 0; offset < items.length;) {
    if (signal.aborted) return;
    const saved = offset === 0 && trialAnswers;
    const batch = items.slice(offset, offset + (saved ? saved.length : size));
    $('#progress').textContent = t('progressText', { done: offset, total: items.length });
    $('progress').value = offset / items.length;
    try {
      const answers = saved || (settings.remote ? await AI.suggest(settings,batch,[...names],signal,context) : batch.map(item => Core.localSuggestion(item,existing,localIndex)));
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
    offset += batch.length;
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  if (signal.aborted) return;
  if (!proposals.length) return show(t('taggingFailed'),`<p class="hint">${esc(t('taggingFailedBody', { warning }))}</p>`,{extra:action('settings',t('settings'),'settings')});
  preview(proposals, warning, existing);
}

function preview(proposals, warning, existing) {
  const names = new Set([...existing, ...proposals.map(entry => entry.category).filter(Boolean)]);
  const known = new Map(existing.map(name => [Core.nameKey(name),name]));
  const body = `${warning ? `<p class="hint">${esc(t('partialWarning', { warning }))}</p>` : ''}
    <p class="hint">${esc(t('previewHint'))}</p>
    <datalist id="preview-categories">${[...names].map(name => `<option value="${esc(name)}"></option>`).join('')}</datalist>
    <div class="preview-tools">${folderInput()}<div class="inline">${check(t('selectAllCurrent'),'toggle',true)}<span class="grow"></span><span class="muted" id="preview-count" aria-live="polite"></span></div></div>
    ${proposals.map(({item,tags,category,note,hasSuggestion}, index) => `<div class="preview stack" data-index="${index}">
      <div class="row">${check('','apply',hasSuggestion)}${siteIcon(item)}${details(item)}<span class="new-category" hidden>${esc(t('newCategoryBadge'))}</span></div>
      ${hasSuggestion ? '' : `<span class="muted">${esc(t('noReliableTags'))}</span>`}
      <div class="row"><input aria-label="${esc(t('category'))}" class="field" name="category" list="preview-categories" maxlength="40" placeholder="${esc(t('uncategorized'))}" value="${esc(category)}">
        <textarea aria-label="${esc(t('tags'))}" class="field" rows="1" name="tags" placeholder="${esc(t('inputTagsPlaceholder'))}">${esc(tags.join(I18n.isEn() ? ', ' : '，'))}</textarea></div>
      ${note ? `<input class="field" name="note" aria-label="${esc(t('summaryFieldAria'))}" value="${esc(note)}">` : ''}</div>`).join('')}`;
  const form = show(t('previewTitle', { count: proposals.length }),body, {
    label: t('applySelected'), wide: true,
    async submit() {
      const edits = chosenRows().map(row => {
        const {item} = proposals[row.dataset.index];
        const tags = Core.tags(row.querySelector('[name=tags]').value);
        if (!tags.length) throw new Error(t('fillTagsError'));
        const category = row.querySelector('[name=category]').value.trim();
        if (category && !existing.includes(category) && (!Core.validName(category) || category === '未分类' || category === t('uncategorized'))) {
          throw new Error(t('invalidCategoryPreviewError'));
        }
        const note = row.querySelector('[name=note]')?.value.trim();
        return {item, values:{tags, category, ...(note && {note})}};
      });
      if (!edits.length) throw new Error(t('selectAtLeastOne'));
      await Store.change(async data => {
        const latest = await Store.load(data);
        const byId = new Map(latest.items.map(item => [item.id,item]));
        const available = new Map(data.categories.map(name => [Core.nameKey(name),name]));
        for (const {item, values} of edits) {
          const current = byId.get(item.id);
          const key = Core.nameKey(values.category);
          if (current?.url !== item.url || current.parentId !== item.parentId || current.folder !== item.folder || current.title !== item.title || current.note !== item.note || current.category !== item.category || JSON.stringify(current.tags) !== JSON.stringify(item.tags) || (known.has(key) && !available.has(key))) {
            throw new Error(t('staleBookmarksError'));
          }
          if (values.category && !available.has(key)) {
            data.categories.push(values.category);
            available.set(key,values.category);
          }
          if (!data.categories.includes(values.category)) values.category = available.get(key) || '';
          Store.patch(data,item.id,values);
        }
      });
      await done(t('tagsUpdatedCount', { count: edits.length }));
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
    $('#preview-count').textContent = total ? t('previewCountLine', { total, chosen: count }) + (added.size ? t('previewCountNewCat', { added: added.size }) : '') : t('previewNoMatch');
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
  if (!Store.native) return show(t('tabManager'),`<p class="hint">${esc(t('tabsDemoHint'))}</p>`);
  if (!await chrome.permissions.request({permissions:['tabs']})) throw new Error(t('tabsPermError'));
  const current = await chrome.tabs.getCurrent();
  const tabs = (await chrome.tabs.query({windowId:current.windowId})).filter(tab => tab.id !== current.id && !tab.pinned && tab.url && !tab.url.startsWith(chrome.runtime.getURL('')));
  if (!tabs.length) return show(t('tabManager'),`<p class="muted">${esc(t('tabsEmpty'))}</p>`);
  const form = show(t('tabManager'), `
    <p class="hint">${esc(t('tabsHint'))}</p>
    <input class="field" name="query" placeholder="${esc(t('tabsSearchPlaceholder'))}">
    <div class="inline">${check(t('selectAllSearchResults'),'toggle')}<span class="grow"></span><button class="tool accent" id="dupe-tabs" type="button">${esc(t('selectDuplicateTabs'))}</button></div>
    <div class="tab-scroll">${tabs.map(tab => `<div class="row">${check('','tabs',false,tab.id)}${details({...tab,host:tab.url})}${tab.audible ? `<span class="muted">${esc(t('playingAudio'))}</span>` : ''}${Core.safeUrl(tab.url) ? small('save-tab',t('saveAsBookmark'),'bookmark',tab.id) : ''}</div>`).join('')}</div>`, {
    label:t('closeSelected'), wide:true,
    submit(values, fields) {
      const ids = new Set(fields.getAll('tabs'));
      const chosen = tabs.filter(tab => ids.has(String(tab.id)));
      if (!chosen.length) throw new Error(t('selectTabsFirst'));
      show(t('closeTabsTitle', { count: chosen.length }), `<p class="hint">${esc(t('closeTabsHint'))}</p><div>${chosen.map(tab => `<div class="row">${details(tab)}</div>`).join('')}</div>`, {
        label:t('closeTabsBtn', { count: chosen.length }),danger:true,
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
          notify(t('closedTabsNotify', { closed: count, skipped: chosen.length - count }));
        }
      });
    }
  });
  form.querySelectorAll('[data-action="save-tab"]').forEach(button => {
    button.onclick = event => {
      event.stopPropagation();
      const tab = tabs.find(entry => entry.id === Number(button.dataset.value));
      bookmarkPage(tab).catch(report);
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
    if (!boxes.some(box => box.checked)) notify(t('noDuplicateTabs'));
  };
}

Object.assign(actions, {
  settings: section => aiSettings(section), test:testConnection, tabs:manageTabs,
  ai(value, button, item) {
    startTagging(item ? [item] : selected.size ? selectedItems() : visible, !!item || selected.size > 0);
  }
});
