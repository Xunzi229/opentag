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
    trigger.querySelector('kbd').textContent = shortcut || '快捷搜索';
    trigger.title = `快捷搜索所有书签${shortcut ? ' · ' + shortcut : ''}（在「设置 → 快捷搜索」中修改）`;
    const label = shortcut ? '有冲突' : '待设置';
    for (const tag of [badge, $('#settings-shortcut-badge')]) {
      if (!tag) continue;
      tag.hidden = !warning;
      tag.textContent = label;
      tag.title = warning;
    }
    if (!$('#shortcut-keys')) return;
    $('#shortcut-keys').innerHTML = shortcut ? shortcut.split('+').map(key => `<kbd>${esc(key)}</kbd>`).join(' + ') : '未绑定';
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
        if (!binding) issue = '快捷搜索未绑定，可能已被其他扩展占用，或已手动清除。请重新指定快捷键。';
        else if (commands.some(entry => entry.name !== command && entry.shortcut === binding)) {
          issue = '此快捷键与 OpenTag 的另一个操作冲突，请换一个组合。';
        } else if (/^(Ctrl|Command|⌘)\+?K$/i.test(binding)) {
          issue = '此快捷键与管理页的当前视图搜索冲突，建议更换组合。';
        }
      } catch {
        binding = '';
        issue = '无法读取浏览器快捷键，请在扩展快捷键页面检查绑定。';
      }
    }
    if (shortcut !== binding || warning !== issue) {
      if (issue && !modal.open) notify('快捷搜索需要检查，请打开「设置 → 快捷搜索」');
      shortcut = binding;
      warning = issue;
      testResult('');
    }
    display();
  }

  function html() {
    return `
      <div class="segments" id="quick-settings-tabs">
        <button type="button" class="active" aria-pressed="true" aria-controls="quick-tab-shortcut">${icon('keyboard',16)}快捷键</button>
        <button type="button" aria-pressed="false" aria-controls="quick-tab-appearance">${icon('sparkles',16)}搜索框外观</button>
      </div>
      <div id="quick-tab-shortcut" class="stack">
        <div class="shortcut-binding"><strong>${icon('search',18)}快捷搜索书签</strong><span id="shortcut-keys"></span></div>
        <p class="hint shortcut-alert" id="shortcut-issue" role="alert" hidden></p>
        ${Store.native ? `
          <p class="muted">默认 ${suggestedHint}。点击「修改快捷键」，在浏览器中找到 OpenTag 的「快捷搜索书签」，点铅笔后按下新组合。返回这里会自动更新。</p>
          <div class="inline"><button type="button" class="btn primary" id="shortcut-edit">${icon('external-link',16)}修改快捷键</button>
            <button type="button" class="btn secondary" id="shortcut-test">测试快捷键</button></div>
          <p class="hint" id="shortcut-result" role="status" hidden></p>
          <p class="muted">浏览器在前台时生效，仅在普通网页和 OpenTag 管理页激活，浏览器设置页及其他扩展页面不会触发。如果没有弹窗，请检查输入法简繁切换、系统快捷键或其他扩展是否占用了该组合。</p>`
          : '<p class="hint">演示模式仅支持在本页试用默认组合。安装扩展后可在浏览器中修改和测试快捷键。</p>'}
      </div>
      <div id="quick-tab-appearance" class="stack" hidden>
        <div class="quick-opacity-box">
          <div class="quick-opacity-head">
            <label for="quick-opacity">搜索框背景不透明度</label>
            <span class="quick-opacity-actions"><strong id="quick-opacity-value"></strong><button type="button" class="link-btn" id="quick-opacity-reset">恢复默认</button></span>
          </div>
          <input type="range" id="quick-opacity" min="40" max="100" step="1" value="${Store.defaultQuickOpacity}" aria-label="搜索框背景不透明度">
          <div class="quick-opacity-scale"><span>更透明（40%）</span><span>毛玻璃效果</span><span>完全不透明（100%）</span></div>
          <div class="quick-opacity-stage" aria-hidden="true">
            <div class="quick-opacity-preview" id="quick-opacity-preview">${icon('search',15)}<span>搜索书签、标签、网址…</span><kbd>Esc</kbd></div>
          </div>
          <p class="muted">拖动滑块实时生效并自动保存。调低不透明度后会开启毛玻璃模糊效果，100% 为纯白不透明背景。</p>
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
      catch { testResult(`请在浏览器地址栏打开 ${settingsUrl}`, true); }
    };
    $('#shortcut-test').onclick = () => {
      testResult(`请在 8 秒内按下 ${shortcut}。看到搜索框后，按 Esc 返回。`);
      $('#shortcut-test').disabled = true;
      testTimer = setTimeout(() => testResult('未收到快捷键。若已按下，可能存在快捷键冲突或系统拦截，请换一个组合再试。', true), 8000);
    };
    const received = name => {
      if (testTimer && name === command) testResult(`已收到 ${shortcut}，快捷键测试通过。`);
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
  return { html, mount };
})();
