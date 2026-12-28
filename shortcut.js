const ShortcutSettings = (() => {
  const $ = selector => document.querySelector(selector);
  const command = 'quick-search';
  const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.userAgentData?.platform || navigator.platform || navigator.userAgent);
  const suggested = isMac ? 'Control+Shift+F' : 'Ctrl+Shift+F';
  const suggestedHint = isMac ? 'Control+Shift+F（⌃⇧F）' : 'Ctrl+Shift+F';
  const settingsUrl = /Edg\//.test(navigator.userAgent) ? 'edge://extensions/shortcuts' : 'chrome://extensions/shortcuts';
  const trigger = $('#quick-trigger');
  const badge = $('#shortcut-warning');
  const setup = $('#setup-shortcut');
  let shortcut = '';
  let warning = '';
  let currentTab = 'quick-tab-shortcut';
  let testTimer;
  let refreshOpacityPreview = () => {};

  function testResult(text, problem = false) {
    clearTimeout(testTimer);
    testTimer = null;
    const result = $('#shortcut-result');
    if (!result) return;
    result.hidden = !text;
    result.textContent = text;
    result.classList.toggle('shortcut-alert', problem);
    const testButton = $('#shortcut-test');
    if (testButton) testButton.disabled = !shortcut;
  }

  function display() {
    if (trigger) {
      trigger.querySelector('kbd').textContent = shortcut || t('quickSearch');
      trigger.title = shortcut ? t('quickTriggerTitleKey', { shortcut }) : t('quickTriggerTitleNoKey');
    } else $('#home-quick-binding').textContent = shortcut || t('unbound');
    const label = shortcut ? t('shortcutConflict') : t('shortcutUnset');
    for (const tag of [badge, $('#settings-shortcut-badge')]) {
      if (!tag) continue;
      tag.hidden = !warning;
      tag.textContent = label;
      tag.title = warning;
    }
    if (!$('#shortcut-keys')) return;
    $('#shortcut-keys').innerHTML = shortcut ? shortcut.split('+').map(key => `<kbd>${esc(key)}</kbd>`).join(' + ') : esc(t('unbound'));
    const demoKey = $('#shortcut-demo-key');
    if (demoKey) demoKey.textContent = shortcut || suggested;
    $('#shortcut-issue').hidden = !warning;
    $('#shortcut-issue').textContent = warning;
    const testButton = $('#shortcut-test');
    if (testButton) testButton.disabled = !shortcut || !!testTimer;
  }

  async function refreshShortcut() {
    let binding = suggested;
    let issue = '';
    let unbound = false;
    if (Store.native) {
      try {
        const commands = await chrome.commands.getAll();
        binding = commands.find(entry => entry.name === command)?.shortcut || '';
        unbound = !binding;
        if (unbound) issue = t('shortcutUnboundIssue');
        else if (commands.some(entry => entry.name !== command && entry.shortcut === binding)) {
          issue = t('shortcutDuplicateIssue');
        } else if (/^(Ctrl|Command|⌘)\+?K$/i.test(binding)) {
          issue = t('shortcutCtrlKIssue');
        }
      } catch {
        binding = '';
        issue = t('shortcutReadError');
      }
    }
    if (setup) setup.hidden = !unbound;
    if (shortcut !== binding || warning !== issue) {
      if (trigger && issue && !modal.open) notify(t('shortcutCheckNotify'));
      shortcut = binding;
      warning = issue;
      testResult('');
    }
    display();
  }

  function html() {
    return `
      <div class="segments" id="quick-settings-tabs">
        <button type="button" class="active" aria-pressed="true" aria-controls="quick-tab-shortcut">${icon('keyboard',16)}${esc(t('tabShortcut'))}</button>
        <button type="button" aria-pressed="false" aria-controls="quick-tab-opening">${icon('panels-top-left',16)}${esc(t('tabOpening'))}</button>
        <button type="button" aria-pressed="false" aria-controls="quick-tab-appearance">${icon('sparkles',16)}${esc(t('tabAppearance'))}</button>
      </div>
      <div id="quick-tab-shortcut" class="stack">
        <section class="shortcut-group">
          <div class="shortcut-group-head">
            <div class="shortcut-group-title">
              <strong>${icon('search',17)}${esc(t('quickSearchBookmarks'))}</strong>
              <p class="shortcut-group-desc">${esc(t('shortcutDemoCaption'))}</p>
            </div>
            <span id="shortcut-keys"></span>
          </div>
          <p class="hint shortcut-alert" id="shortcut-issue" role="alert" hidden></p>
          <div class="shortcut-demo-stage" aria-hidden="true">
            <div class="shortcut-demo-trigger"><kbd id="shortcut-demo-key">${esc(shortcut || suggested)}</kbd><span class="shortcut-demo-arrow">→</span></div>
            <div class="shortcut-demo-card">
              <div class="shortcut-demo-input">${icon('search',13)}<span>${esc(t('shortcutDemoSearch'))}</span><kbd>Esc</kbd></div>
              <div class="shortcut-demo-row active">
                <span class="shortcut-demo-fav">O</span>
                <div class="shortcut-demo-meta"><strong>${esc(t('shortcutDemoItemTitle'))}</strong><span>${esc(t('shortcutDemoItemMeta'))}</span></div>
                <span class="shortcut-demo-enter">↵</span>
              </div>
            </div>
          </div>
          <label class="inline toggle"><input type="checkbox" id="quick-home-fallback" disabled>${esc(t('quickHomeFallback'))}</label>
          ${Store.native ? `
            <div class="shortcut-group-foot">
              <div class="inline">
                <button type="button" class="btn primary compact" id="shortcut-edit">${icon('external-link',15)}${esc(t('editShortcut'))}</button>
                <button type="button" class="btn secondary compact" id="shortcut-test">${esc(t('testShortcut'))}</button>
              </div>
              <p class="shortcut-group-note">${esc(t('shortcutDefaultDesc', { shortcut: suggestedHint }))} ${esc(t('shortcutScopeNote'))}</p>
            </div>
            <p class="hint" id="shortcut-result" role="status" hidden></p>`
            : `<p class="shortcut-group-note">${esc(t(trigger ? 'shortcutDemoNote' : 'homeShortcutDemo'))}</p>`}
        </section>

        <section class="shortcut-group">
          <div class="shortcut-group-head">
            <div class="shortcut-group-title">
              <label for="quick-copy-modifier"><strong>${icon('copy',17)}${esc(t('copyUrl'))}</strong></label>
              <p class="shortcut-group-desc">${esc(t('copyDemoCaption'))}</p>
            </div>
            <select class="field" id="quick-copy-modifier" disabled>
              ${Object.entries(Store.copyModifierNames).map(([key, shortcut]) =>
                option(key, key === Store.defaultCopyModifier ? t('defaultCopyShortcut', { shortcut }) : shortcut, Store.defaultCopyModifier)
              ).join('')}
            </select>
          </div>
          <div class="shortcut-demo-stage" aria-hidden="true">
            <div class="shortcut-demo-card">
              <div class="shortcut-demo-status">
                <span class="shortcut-demo-copied">${icon('check',12)}${esc(t('copyDemoBadge'))}</span>
                <span class="shortcut-demo-url">https://docs.opentag.dev/guide</span>
              </div>
              <div class="shortcut-demo-row active">
                <span class="shortcut-demo-fav">O</span>
                <div class="shortcut-demo-meta"><strong>${esc(t('shortcutDemoItemTitle'))}</strong><span>${esc(t('shortcutDemoItemMeta'))}</span></div>
                <span class="shortcut-demo-pill" id="copy-demo-pill">${esc(Store.copyModifiers[Store.defaultCopyModifier])}↵ ${esc(t('quickCopyAction'))}</span>
              </div>
            </div>
          </div>
        </section>
      </div>
      <div id="quick-tab-opening" class="stack" hidden>
        <section class="shortcut-group">
          <div class="shortcut-group-head">
            <div class="shortcut-group-title">
              <label for="quick-tab-scope"><strong>${icon('panels-top-left',17)}${esc(t('quickTabScope'))}</strong></label>
              <p class="shortcut-group-desc">${esc(t('quickTabMatch'))}</p>
            </div>
            <select class="field" id="quick-tab-scope" disabled>
              ${option('all',t('quickAllWindows'))}
              ${option('current',t('quickCurrentWindow'))}
              ${option('off',t('quickAlwaysNew'))}
            </select>
          </div>
          <div class="quick-keys">
            <span><kbd>Enter</kbd> ${esc(t('quickSwitchTab'))}</span>
            <span><kbd id="quick-new-key"></kbd> ${esc(t('quickForceNew'))}</span>
          </div>
          <div class="inline">
            <p class="shortcut-group-note grow" id="quick-tab-status" role="status"></p>
            <button type="button" class="btn primary compact" id="quick-grant-tabs" hidden>${esc(t('quickGrantTabs'))}</button>
          </div>
        </section>
        <section class="shortcut-group">
          <div class="shortcut-group-head">
            <div class="shortcut-group-title">
              <label for="quick-omnibox"><strong>${icon('globe',17)}${esc(t('omniboxTitle'))}</strong></label>
              <p class="shortcut-group-desc">${esc(t('omniboxGuide'))}</p>
            </div>
            <select class="field" id="quick-omnibox" disabled>
              ${option('currentTab',t('omniboxCurrent'))}
              ${option('newForegroundTab',t('omniboxNew'))}
              ${option('newBackgroundTab',t('omniboxBackground'))}
              ${option('off',t('omniboxOff'))}
            </select>
          </div>
          <div class="quick-keys">
            <kbd>ot</kbd> → <kbd>${esc(t('spaceKey'))}</kbd> → <span>sheji</span> → <kbd>Enter</kbd>
          </div>
          <p class="shortcut-group-note" id="quick-omnibox-note"></p>
        </section>
        <p class="shortcut-group-note">${esc(t(Store.native ? 'quickAutoSave' : 'quickExtensionOnly'))}</p>
      </div>
      <div id="quick-tab-appearance" class="stack" hidden>
        <div class="quick-opacity-box">
          <div class="quick-opacity-head">
            <label for="quick-opacity">${esc(t('quickOpacityLabel'))}</label>
            <span class="quick-opacity-actions"><strong id="quick-opacity-value"></strong><button type="button" class="link-btn" id="quick-opacity-reset">${esc(t('restoreDefault'))}</button></span>
          </div>
          <input type="range" id="quick-opacity" min="40" max="100" step="1" value="${Store.defaultQuickOpacity}" aria-label="${esc(t('quickOpacityLabel'))}">
          <div class="quick-opacity-scale"><span>${esc(t('opacityMoreTransparent'))}</span><span>${esc(t('opacityFrosted'))}</span><span>${esc(t('opacityOpaque'))}</span></div>
          <div class="quick-opacity-stage" aria-hidden="true">
            <div class="quick-opacity-preview" id="quick-opacity-preview">${icon('search',15)}<span>${esc(t('opacityPreviewPlaceholder'))}</span><kbd>Esc</kbd></div>
          </div>
          <p class="muted">${esc(t('opacityDesc'))}</p>
        </div>
      </div>`;
  }

  async function mountOpening(report) {
    const scope = $('#quick-tab-scope');
    const omnibox = $('#quick-omnibox');
    const grant = $('#quick-grant-tabs');
    const fallback = $('#quick-home-fallback');
    const status = $('#quick-tab-status');
    const note = $('#quick-omnibox-note');
    const permission = {permissions:['tabs']};
    let options = await Store.quickOptions();
    let allowed = Store.native && await chrome.permissions.contains(permission);
    function update() {
      const off = scope.value === 'off';
      for (const input of [scope, omnibox]) {
        input.closest('section').classList.toggle('is-off', input.value === 'off');
      }
      grant.hidden = !Store.native || off || allowed;
      status.textContent = t(off ? 'quickScopeOff' : allowed ? 'quickTabsGranted' : 'quickTabsRequired');
      note.textContent = t(omnibox.value === 'off' ? 'omniboxOffNote' : 'omniboxExample');
    }
    for (const [input, key, field = 'value'] of [
      [scope,'tabScope'], [omnibox,'omnibox'], [fallback,'openHomeOnFailure','checked']
    ]) {
      input[field] = options[key];
      input.disabled = !Store.native;
      input.onchange = async () => {
        input.disabled = true;
        try {
          options = await Store.quickOptions({[key]:input[field]});
          update();
        } catch (error) {
          input[field] = options[key];
          report(error);
        } finally { input.disabled = false; }
      };
    }
    update();
    grant.onclick = async () => {
      setBusy(grant,true);
      try {
        allowed = await chrome.permissions.request(permission);
        update();
        if (!allowed) status.textContent = t('quickTabsDenied');
      } catch (error) { report(error); }
      finally { setBusy(grant,false); }
    };
  }

  function testPassed() {
    if (!testTimer) return false;
    testResult(t('testShortcutPassed', { shortcut }));
    return true;
  }

  async function editShortcut(report) {
    testResult('');
    try { await chrome.tabs.create({ url: settingsUrl }); }
    catch { report(new Error(t('openShortcutUrlError', { url: settingsUrl }))); }
  }

  function mount(signal,report) {
    refreshShortcut();
    const tabs = document.querySelectorAll('#quick-settings-tabs button');
    function selectTab(id) {
      currentTab = id;
      for (const choice of tabs) {
        const active = choice.getAttribute('aria-controls') === id;
        choice.classList.toggle('active', active);
        choice.setAttribute('aria-pressed', String(active));
        document.getElementById(choice.getAttribute('aria-controls')).hidden = !active;
      }
    }
    selectTab(currentTab);
    for (const tab of tabs) tab.onclick = () => {
      selectTab(tab.getAttribute('aria-controls'));
      tab.closest('.modal-body, #pref-sections').scrollTop = 0;
    };
    const copyInput = $('#quick-copy-modifier');
    const copyDemoPill = $('#copy-demo-pill');
    const newKey = $('#quick-new-key');
    const updateCopyDemo = key => {
      if (copyDemoPill) copyDemoPill.textContent = `${Store.copyModifiers[key] || Store.copyModifiers[Store.defaultCopyModifier]}↵ ${t('quickCopyAction')}`;
      newKey.textContent = Store.copyModifierNames[Store.newTabModifier(key)];
    };
    let saved;
    copyInput.onchange = async () => {
      copyInput.disabled = true;
      try {
        saved = await Store.quickCopyModifier(copyInput.value);
        updateCopyDemo(saved);
      } catch (error) {
        copyInput.value = saved;
        report(error);
      } finally { copyInput.disabled = false; }
    };
    const opacityInput = $('#quick-opacity');
    const opacityValue = $('#quick-opacity-value');
    const opacityReset = $('#quick-opacity-reset');
    const quickSection = $('#settings-section-quick');
    let opacitySaveTimer;
    function renderOpacity(value) {
      const pct = Math.min(100, Math.max(40, Math.round(Number(value) || Store.defaultQuickOpacity)));
      const blur = pct < 100 ? Math.round(12 + (100 - pct) * 0.16) : 0;
      opacityInput.value = String(pct);
      opacityValue.textContent = `${pct}%`;
      opacityReset.hidden = pct === Store.defaultQuickOpacity;
      if (quickSection) {
        quickSection.style.setProperty('--quick-demo-alpha', String(pct / 100));
        quickSection.style.setProperty('--quick-demo-blur', blur ? `blur(${blur}px) saturate(160%)` : 'none');
        quickSection.style.setProperty('--quick-demo-border-light', pct < 100 ? '0.55' : '0.9');
        quickSection.style.setProperty('--quick-demo-border-dark', pct < 100 ? '0.16' : '0.12');
      }
      if (trigger) QuickSearch.applyOpacity(pct);
    }
    if (trigger) refreshOpacityPreview = () => renderOpacity(opacityInput.value);
    function syncOptions(changes) {
      if (!changes || changes.tabScope || changes.omnibox || changes.openHomeOnFailure) mountOpening(report).catch(report);
      if (!changes || changes.quickCopyModifier) Store.quickCopyModifier().then(key => {
        saved = copyInput.value = key;
        updateCopyDemo(key);
        copyInput.disabled = false;
      }).catch(report);
      if (!changes || changes.quickBgOpacity) Store.quickOpacity().then(renderOpacity);
    }
    syncOptions();
    if (Store.native) {
      chrome.storage.local.onChanged.addListener(syncOptions);
      signal.addEventListener('abort', () => chrome.storage.local.onChanged.removeListener(syncOptions), {once:true});
    } else window.addEventListener('storage', ({key}) => syncOptions({[key]:true}), {signal});
    opacityInput.oninput = () => {
      renderOpacity(opacityInput.value);
      clearTimeout(opacitySaveTimer);
      opacitySaveTimer = setTimeout(() => Store.quickOpacity(opacityInput.value), 120);
    };
    opacityInput.onchange = () => {
      clearTimeout(opacitySaveTimer);
      Store.quickOpacity(opacityInput.value);
    };
    opacityReset.onclick = () => {
      clearTimeout(opacitySaveTimer);
      renderOpacity(Store.defaultQuickOpacity);
      Store.quickOpacity(Store.defaultQuickOpacity);
    };
    signal.addEventListener('abort', () => clearTimeout(opacitySaveTimer), { once:true });
    if (!Store.native) return;
    $('#shortcut-edit').onclick = () => editShortcut(report);
    $('#shortcut-test').onclick = () => {
      testResult(t(trigger ? 'testShortcutPrompt' : 'homeShortcutTest', { shortcut }));
      $('#shortcut-test').disabled = true;
      testTimer = setTimeout(() => testResult(t('testShortcutTimeout'), true), 8000);
    };
    signal.addEventListener('abort', () => testResult(''), {once:true});
    if (!trigger) return;
    const received = name => { if (name === command) testPassed(); };
    chrome.commands.onCommand.addListener(received);
    signal.addEventListener('abort', () => chrome.commands.onCommand.removeListener(received), {once:true});
  }

  if (Store.native) {
    if (setup) setup.onclick = () => editShortcut(err => { $('#status').textContent = err.message; });
    const refreshVisible = () => {
      if (trigger || $('#home-quick-binding')) refreshShortcut();
    };
    window.addEventListener('focus', refreshVisible);
    chrome.tabs.getCurrent().then(current => {
      chrome.tabs.onActivated.addListener(({tabId}) => {
        if (tabId === current?.id) refreshVisible();
      });
    });
  }
  if (!trigger) return {html,mount,refresh:refreshShortcut,testPassed};
  actions.shortcuts = () => actions.settings('quick');
  if (!Store.native) {
    document.addEventListener('keydown', event => {
      if (event.ctrlKey && event.shiftKey && !event.altKey && !event.metaKey && !event.isComposing && !event.repeat && event.code === 'KeyF') {
        event.preventDefault();
        QuickSearch.show();
      }
    });
  }
  refreshShortcut();
  return { html, mount, refresh: refreshShortcut, refreshOpacityPreview: () => refreshOpacityPreview() };
})();
