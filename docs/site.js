const english = new URLSearchParams(location.search).get('lang') === 'en';
if (english) {
  document.documentElement.lang = 'en';
  document.title = 'OpenTag – Bookmark Manager';
  for (const element of document.querySelectorAll('[data-en]')) element.textContent = element.dataset.en;
  for (const element of document.querySelectorAll('[data-en-placeholder]')) element.setAttribute('placeholder', element.dataset.enPlaceholder);
  for (const element of document.querySelectorAll('[data-en-aria]')) element.setAttribute('aria-label', element.dataset.enAria);
  for (const link of document.querySelectorAll('[href="privacy.html"]')) link.href = 'privacy.html#en';
  document.querySelector('#language').href = '?lang=zh';
}

const screenImage = document.querySelector('#screen');
const buttons = document.querySelectorAll('[data-image]');
if (screenImage && buttons.length) {
  screenImage.alt = buttons[0].textContent;
  for (const button of buttons) {
    button.onclick = () => {
      for (const choice of buttons) choice.setAttribute('aria-pressed', String(choice === button));
      screenImage.src = `images/${button.dataset.image}.png`;
      screenImage.alt = button.textContent;
    };
  }
}

(() => {
  const stage = document.querySelector('#qs-stage');
  const overlay = document.querySelector('#qs-overlay');
  const input = document.querySelector('#qs-input');
  const clearBtn = document.querySelector('#qs-clear');
  const countEl = document.querySelector('#qs-count');
  const hintEl = document.querySelector('#qs-hint');
  const toastEl = document.querySelector('#qs-toast');
  const listEl = document.querySelector('#qs-list');
  const hueInput = document.querySelector('#qs-hue');
  const opacityInput = document.querySelector('#qs-opacity');
  const opacityVal = document.querySelector('#qs-opacity-val');
  const swatches = [...document.querySelectorAll('.qs-swatch')];
  const themeBtns = [...document.querySelectorAll('.qs-theme-btn')];
  if (!stage || !listEl) return;

  const platform = navigator.userAgentData?.platform || navigator.platform || navigator.userAgent;
  const isMac = /Mac|iPhone|iPad|iPod/i.test(platform);
  const isWindows = /\bWin(?:dows|32|64)\b/i.test(platform);
  const copyModLabel = isMac ? '⌘' : isWindows ? 'Alt+' : 'Ctrl+';
  const isCopyMod = event => isMac ? event.metaKey : isWindows ? event.altKey : event.ctrlKey;

  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  const demoItems = [
    {
      title: english ? 'Figma – Collaborative UI Design Tool' : 'Figma · 协同界面设计与原型工具',
      host: 'figma.com', url: 'https://www.figma.com/design',
      folder: english ? 'Bookmarks Bar / Design' : '书签栏 / 设计灵感',
      tags: english ? ['Design', 'UI/UX', 'Prototype'] : ['设计', 'UI/UX', '原型'],
      pinyin: 'sheji sj yuanxing yx jiemian jm design'
    },
    {
      title: english ? 'GitHub Trending Repositories' : 'GitHub · 热门开源项目与代码托管',
      host: 'github.com', url: 'https://github.com/trending',
      folder: english ? 'Bookmarks Bar / Development' : '书签栏 / 开发技术',
      tags: english ? ['Git', 'Open Source', 'Code'] : ['开源', '开发', '代码托管'],
      pinyin: 'kaifa kf kaiyuan ky daima dm git'
    },
    {
      title: english ? 'Claude – AI Assistant by Anthropic' : 'Claude · 长文本分析与编程 AI 助手',
      host: 'claude.ai', url: 'https://claude.ai/new',
      folder: english ? 'Bookmarks Bar / AI' : '书签栏 / 人工智能',
      tags: ['AI', english ? 'Assistant' : '大语言模型', english ? 'Coding' : '编程'],
      pinyin: 'rengongzhineng rgzn damoxing dmx zhushou zs biancheng bc'
    },
    {
      title: english ? 'Playwright End-to-End Testing Docs' : 'Playwright 端到端自动化测试指南',
      host: 'playwright.dev', url: 'https://playwright.dev/docs/intro',
      folder: english ? 'Bookmarks Bar / Testing' : '书签栏 / 自动化测试',
      tags: ['E2E', english ? 'Testing' : '自动化测试', english ? 'Docs' : '文档'],
      pinyin: 'zidonghuaceshi zdcs duandaoduan ddd wendang wd'
    },
    {
      title: english ? 'Notion – Connected Workspace & Notes' : 'Notion · 个人知识库与协作笔记',
      host: 'notion.so', url: 'https://www.notion.so',
      folder: english ? 'Bookmarks Bar / Productivity' : '书签栏 / 效率工具',
      tags: [english ? 'Notes' : '笔记', english ? 'Wiki' : '知识管理', english ? 'Workspace' : '协作'],
      pinyin: 'xiaolv xl biji bj zhishiku zsk xiezuo xz'
    },
    {
      title: english ? 'MDN Web Docs – CSS & JavaScript' : 'MDN Web Docs · 前端接口与 CSS 参考',
      host: 'developer.mozilla.org', url: 'https://developer.mozilla.org/docs/Web',
      folder: english ? 'Bookmarks Bar / Learning' : '书签栏 / 学习资源',
      tags: [english ? 'Frontend' : '前端', 'CSS', english ? 'Docs' : '教程'],
      pinyin: 'qianduan qd xuexi xx jiaocheng jc'
    },
    {
      title: english ? 'Raycast – Launcher & Shortcuts' : 'Raycast · 效率启动器与快捷键工作流',
      host: 'raycast.com', url: 'https://www.raycast.com',
      folder: english ? 'Bookmarks Bar / Tools' : '书签栏 / 效率工具',
      tags: [english ? 'Productivity' : '效率', english ? 'Shortcuts' : '快捷键', english ? 'Workflow' : '工作流'],
      pinyin: 'xiaolv xl kuaijiejian kjj gongzuoliu gzl'
    }
  ];

  let filtered = [...demoItems];
  let active = 0;
  let toastTimer;

  function showToast(text) {
    toastEl.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg><span>${esc(text)}</span>`;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 1600);
  }

  function updateHint(copyMode) {
    overlay.classList.toggle('qs-copy-mode', copyMode);
    if (copyMode && filtered[active]) {
      hintEl.textContent = filtered[active].url;
    } else {
      hintEl.textContent = english ? `${copyModLabel}↵ Copy URL` : `${copyModLabel}↵ 复制网址`;
    }
  }

  async function copyItem(index) {
    const item = filtered[index];
    if (!item) return;
    try { await navigator.clipboard.writeText(item.url); } catch {}
    showToast(english ? 'Full URL copied' : '已复制完整网址');
  }

  function select(index, scroll = true) {
    if (!filtered.length) { active = -1; return; }
    listEl.children[active]?.setAttribute('aria-selected', 'false');
    active = (index + filtered.length) % filtered.length;
    const row = listEl.children[active];
    if (row) {
      row.setAttribute('aria-selected', 'true');
      if (scroll) row.scrollIntoView({ block: 'nearest' });
    }
    if (overlay.classList.contains('qs-copy-mode')) updateHint(true);
  }

  function matchesItem(item, query) {
    const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    if (!terms.length) return true;
    const tagsLower = item.tags.map(tag => tag.toLowerCase());
    const haystack = `${item.title} ${item.host} ${item.url} ${item.folder} ${item.pinyin} ${tagsLower.join(' ')}`.toLowerCase();
    return terms.every(term => {
      if (term.startsWith('#')) {
        const tag = term.slice(1);
        return !tag || tagsLower.some(t => t.includes(tag));
      }
      return haystack.includes(term);
    });
  }

  function renderList() {
    const query = input.value;
    filtered = demoItems.filter(item => matchesItem(item, query));
    if (!filtered.length) {
      active = -1;
      countEl.textContent = english ? '0 bookmarks found' : '找到 0 个书签';
      listEl.innerHTML = `<div class="qs-empty">${esc(english ? 'No matching bookmarks. Try "figma", "sheji", or "#AI".' : '没有匹配的书签，试试输入 figma、sheji 或 #AI')}</div>`;
      updateHint(false);
      return;
    }
    countEl.textContent = query.trim()
      ? (english ? `${filtered.length} bookmarks found` : `找到 ${filtered.length} 个书签`)
      : (english ? `Recent & frequent · ${filtered.length} total` : `最近打开与常用 · 共 ${filtered.length} 个`);
    const copyBtnText = `${copyModLabel}↵ ${english ? 'Copy' : '复制'}`;
    listEl.innerHTML = filtered.map((item, idx) => `
      <div class="qs-item" role="option" aria-selected="false" data-index="${idx}" title="${esc(item.url)}">
        <span class="qs-fav">${esc(item.host[0].toUpperCase())}</span>
        <div class="qs-meta">
          <strong>${esc(item.title)}</strong>
          <span>${esc(item.host)} · ${esc(item.folder)}</span>
        </div>
        ${item.tags.slice(0, 2).map(tag => `<span class="qs-tag">${esc(tag)}</span>`).join('')}
        <button type="button" class="qs-copy-btn" data-copy-index="${idx}" tabindex="-1">${esc(copyBtnText)}</button>
      </div>`).join('');
    active = -1;
    select(0, false);
    updateHint(overlay.classList.contains('qs-copy-mode'));
  }

  function applyHue(hue) {
    const parsed = Number(hue);
    const val = Number.isFinite(parsed) ? Math.min(360, Math.max(0, Math.round(parsed))) : 230;
    hueInput.value = String(val);
    stage.style.setProperty('--qs-hue', String(val));
    for (const btn of swatches) {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.hue) === val));
    }
  }

  function applyOpacity(value) {
    const parsed = Number(value);
    const pct = Number.isFinite(parsed) ? Math.min(100, Math.max(40, Math.round(parsed))) : 50;
    const blur = pct < 100 ? Math.round(12 + (100 - pct) * 0.16) : 0;
    opacityInput.value = String(pct);
    opacityVal.textContent = `${pct}%`;
    stage.style.setProperty('--qs-alpha', String(pct / 100));
    stage.style.setProperty('--qs-blur', blur ? `blur(${blur}px) saturate(160%)` : 'none');
    stage.style.setProperty('--qs-border-light', pct < 100 ? '0.55' : '0.9');
    stage.style.setProperty('--qs-border-dark', pct < 100 ? '0.16' : '0.12');
  }

  function applyTheme(mode) {
    stage.dataset.qsTheme = mode === 'dark' ? 'dark' : 'light';
    for (const btn of themeBtns) {
      btn.setAttribute('aria-pressed', String(btn.dataset.theme === stage.dataset.qsTheme));
    }
  }

  for (const evt of ['input', 'change']) {
    hueInput.addEventListener(evt, () => applyHue(hueInput.value));
    opacityInput.addEventListener(evt, () => applyOpacity(opacityInput.value));
  }
  for (const btn of swatches) btn.onclick = () => applyHue(btn.dataset.hue);
  for (const btn of themeBtns) btn.onclick = () => applyTheme(btn.dataset.theme);

  input.oninput = renderList;
  input.onkeydown = event => {
    if (event.isComposing || event.keyCode === 229) return;
    if (isCopyMod(event)) updateHint(true);
    if (!['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'Escape') {
      input.value = '';
      renderList();
    } else if (event.key === 'Enter') {
      if (isCopyMod(event)) copyItem(active);
      else if (filtered[active]) showToast(english ? `Open: ${filtered[active].host}` : `打开书签：${filtered[active].host}`);
    } else {
      select(active + (event.key === 'ArrowDown' ? 1 : -1));
    }
  };
  input.onkeyup = event => { if (!isCopyMod(event)) updateHint(false); };
  input.onblur = () => updateHint(false);

  clearBtn.onclick = () => {
    input.value = '';
    renderList();
    input.focus();
  };
  listEl.onmousemove = event => {
    const row = event.target.closest('.qs-item');
    if (row) select(Number(row.dataset.index), false);
  };
  listEl.onclick = event => {
    const copyBtn = event.target.closest('[data-copy-index]');
    if (copyBtn) {
      event.stopPropagation();
      copyItem(Number(copyBtn.dataset.copyIndex));
      return;
    }
    const row = event.target.closest('.qs-item');
    if (!row) return;
    const idx = Number(row.dataset.index);
    if (isCopyMod(event)) copyItem(idx);
    else if (filtered[idx]) showToast(english ? `Open: ${filtered[idx].host}` : `打开书签：${filtered[idx].host}`);
  };

  applyHue(230);
  applyOpacity(50);
  applyTheme('light');
  renderList();
})();
