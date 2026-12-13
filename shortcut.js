(() => {
  const command = 'quick-search';
  const suggested = 'Ctrl+Shift+F';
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
    $('#shortcut-test').disabled = !shortcut;
  }

  function display() {
    trigger.querySelector('kbd').textContent = shortcut || '快捷搜索';
    trigger.title = `快捷搜索所有书签${shortcut ? ' · ' + shortcut : ''}（在「快捷键设置」中修改）`;
    badge.hidden = !warning;
    badge.textContent = shortcut ? '有冲突' : '待设置';
    badge.title = warning;
    if (!$('#shortcut-keys')) return;
    $('#shortcut-keys').innerHTML = shortcut ? shortcut.split('+').map(key => `<kbd>${esc(key)}</kbd>`).join(' + ') : '未绑定';
    $('#shortcut-issue').hidden = !warning;
    $('#shortcut-issue').textContent = warning;
    $('#shortcut-test').disabled = !shortcut || !!testTimer;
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
      if (issue && !modal.open) notify('快捷搜索需要检查，请打开「快捷键设置」');
      shortcut = binding;
      warning = issue;
      testResult('');
    }
    display();
  }

  actions.shortcuts = () => {
    document.body.classList.remove('expanded');
    show('快捷键设置', `
      <div class="shortcut-binding"><strong>${icon('search',18)}快捷搜索书签</strong><span id="shortcut-keys"></span></div>
      <p class="hint shortcut-alert" id="shortcut-issue" role="alert" hidden></p>
      ${Store.native ? `
        <p class="muted">默认 ${suggested}。点击「修改快捷键」，在浏览器中找到 OpenTag 的「快捷搜索书签」，点铅笔后按下新组合。返回这里会自动更新。</p>
        <div class="inline"><button type="button" class="btn primary" id="shortcut-edit">${icon('external-link',16)}修改快捷键</button>
          <button type="button" class="btn secondary" id="shortcut-test">测试快捷键</button></div>
        <p class="hint" id="shortcut-result" role="status" hidden></p>
        <p class="muted">浏览器在前台时生效。普通网页显示居中浮层，受限页面使用独立窗口。如果没有弹窗，请检查输入法简繁切换、系统快捷键或其他扩展是否占用了该组合。</p>`
        : '<p class="hint">演示模式仅支持在本页试用默认组合。安装扩展后可在浏览器中修改和测试快捷键。</p>'}`);
    refreshShortcut();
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
    controller.signal.addEventListener('abort', () => {
      chrome.commands.onCommand.removeListener(received);
      testResult('');
    }, { once:true });
  };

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
})();
