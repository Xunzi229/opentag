const ShortcutSettings = (() => {
  const command = 'quick-search';
  const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.userAgentData?.platform || navigator.platform || navigator.userAgent);
  const suggested = isMac ? 'Control+Shift+F' : 'Ctrl+Shift+F';
  const suggestedHint = isMac ? 'Control+Shift+F（⌃⇧F）' : 'Ctrl+Shift+F';
  const settingsUrl = /Edg\//.test(navigator.userAgent) ? 'edge://extensions/shortcuts' : 'chrome://extensions/shortcuts';
  const trigger = $('#quick-trigger');
  const badge = $('#shortcut-warning');
  let shortcut = '';
  let warning = '';
  let testTimer;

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
    trigger.querySelector('kbd').textContent = shortcut || t('quickSearch');
    trigger.title = shortcut ? t('quickTriggerTitleKey', { shortcut }) : t('quickTriggerTitleNoKey');
    const label = shortcut ? t('shortcutConflict') : t('shortcutUnset');
    for (const tag of [badge, $('#settings-shortcut-badge')]) {
      if (!tag) continue;
      tag.hidden = !warning;
      tag.textContent = label;
      tag.title = warning;
    }
    if (!$('#shortcut-keys')) return;
    $('#shortcut-keys').innerHTML = shortcut ? shortcut.split('+').map(key => `<kbd>${esc(key)}</kbd>`).join(' + ') : esc(t('unbound'));
    $('#shortcut-issue').hidden = !warning;
    $('#shortcut-issue').textContent = warning;
    const testButton = $('#shortcut-test');
    if (testButton) testButton.disabled = !shortcut || !!testTimer;
  }

  async function refreshShortcut() {
    let binding = suggested;
    let issue = '';
    if (Store.native) {
      try {
        const commands = await chrome.commands.getAll();
        binding = commands.find(entry => entry.name === command)?.shortcut || '';
        if (!binding) issue = t('shortcutUnboundIssue');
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
    if (shortcut !== binding || warning !== issue) {
      if (issue && !modal.open) notify(t('shortcutCheckNotify'));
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
        <button type="button" aria-pressed="false" aria-controls="quick-tab-appearance">${icon('sparkles',16)}${esc(t('tabAppearance'))}</button>
      </div>
      <div id="quick-tab-shortcut" class="stack">
        <div class="shortcut-binding"><strong>${icon('search',18)}${esc(t('quickSearchBookmarks'))}</strong><span id="shortcut-keys"></span></div>
        <p class="hint shortcut-alert" id="shortcut-issue" role="alert" hidden></p>
        ${Store.native ? `
          <p class="muted">${esc(t('shortcutDefaultDesc', { shortcut: suggestedHint }))}</p>
          <div class="inline"><button type="button" class="btn primary" id="shortcut-edit">${icon('external-link',16)}${esc(t('editShortcut'))}</button>
            <button type="button" class="btn secondary" id="shortcut-test">${esc(t('testShortcut'))}</button></div>
          <p class="hint" id="shortcut-result" role="status" hidden></p>
          <p class="muted">${esc(t('shortcutScopeNote'))}</p>`
          : `<p class="hint">${esc(t('shortcutDemoNote'))}</p>`}
        <div class="shortcut-binding">
          <label for="quick-copy-modifier"><strong>${icon('copy',18)}${esc(t('copyUrl'))}</strong></label>
          <select class="field" id="quick-copy-modifier" disabled>
            ${Object.entries(Store.copyModifiers).map(([key, label]) => {
              const shortcut = label + 'Enter';
              return option(key, key === Store.defaultCopyModifier ? t('defaultCopyShortcut', { shortcut }) : shortcut, Store.defaultCopyModifier);
            }).join('')}
          </select>
        </div>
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

  function mount(signal) {
    refreshShortcut();
    const tabs = $$('#quick-settings-tabs button');
    for (const tab of tabs) tab.onclick = () => {
      for (const choice of tabs) {
        const active = choice === tab;
        choice.classList.toggle('active', active);
        choice.setAttribute('aria-pressed', String(active));
        document.getElementById(choice.getAttribute('aria-controls')).hidden = !active;
      }
      $('.modal-body').scrollTop = 0;
    };
    const copyInput = $('#quick-copy-modifier');
    Store.quickCopyModifier().then(saved => {
      copyInput.value = saved;
      copyInput.disabled = false;
      copyInput.onchange = async () => {
        copyInput.disabled = true;
        try {
          saved = await Store.quickCopyModifier(copyInput.value);
        } catch (error) {
          copyInput.value = saved;
          report(error);
        } finally {
          copyInput.disabled = false;
        }
      };
    }).catch(report);
    const opacityInput = $('#quick-opacity');
    const opacityValue = $('#quick-opacity-value');
    const opacityPreview = $('#quick-opacity-preview');
    const opacityReset = $('#quick-opacity-reset');
    let opacitySaveTimer;
    function renderOpacity(value) {
      const pct = Math.min(100, Math.max(40, Math.round(Number(value) || Store.defaultQuickOpacity)));
      const blur = pct < 100 ? Math.round(12 + (100 - pct) * 0.16) : 0;
      opacityInput.value = String(pct);
      opacityValue.textContent = `${pct}%`;
      opacityReset.hidden = pct === Store.defaultQuickOpacity;
      opacityPreview.style.background = `rgba(255, 255, 255, ${pct / 100})`;
      opacityPreview.style.backdropFilter = blur ? `blur(${blur}px) saturate(160%)` : 'none';
      opacityPreview.style.webkitBackdropFilter = opacityPreview.style.backdropFilter;
      QuickSearch.applyOpacity(pct);
    }
    Store.quickOpacity().then(renderOpacity);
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
    $('#shortcut-edit').onclick = async () => {
      testResult('');
      try { await chrome.tabs.create({ url: settingsUrl }); }
      catch { testResult(t('openShortcutUrlError', { url: settingsUrl }), true); }
    };
    $('#shortcut-test').onclick = () => {
      testResult(t('testShortcutPrompt', { shortcut }));
      $('#shortcut-test').disabled = true;
      testTimer = setTimeout(() => testResult(t('testShortcutTimeout'), true), 8000);
    };
    const received = name => {
      if (testTimer && name === command) testResult(t('testShortcutPassed', { shortcut }));
    };
    chrome.commands.onCommand.addListener(received);
    signal.addEventListener('abort', () => {
      chrome.commands.onCommand.removeListener(received);
      testResult('');
    }, { once:true });
  }

  actions.shortcuts = () => actions.settings('quick');

  if (Store.native) {
    window.addEventListener('focus', refreshShortcut);
    chrome.tabs.getCurrent().then(current => {
      chrome.tabs.onActivated.addListener(({tabId}) => {
        if (tabId === current?.id) refreshShortcut();
      });
    });
  } else {
    document.addEventListener('keydown', event => {
      if (event.ctrlKey && event.shiftKey && !event.altKey && !event.metaKey && !event.isComposing && !event.repeat && event.code === 'KeyF') {
        event.preventDefault();
        QuickSearch.show();
      }
    });
  }
  refreshShortcut();
  return { html, mount, refresh: refreshShortcut };
})();
