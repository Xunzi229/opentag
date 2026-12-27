const escapeMap = {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'};
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => escapeMap[char]);
const icon = (name, size = 18) => `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;

const input = (label, name, value = '', attrs = '') => `<label>${label}<input class="field" name="${name}" value="${esc(value)}" ${attrs}></label>`;
const option = (value, label, current) => `<option value="${esc(value)}" ${value === current ? 'selected' : ''}>${esc(label)}</option>`;
const check = (label, name, checked = false, value = 'on') => `<label class="inline"><input type="checkbox" name="${name}" value="${esc(value)}" ${checked ? 'checked' : ''}>${esc(label)}</label>`;

function highlight(text, query, tag = false) {
  let html = '', offset = 0;
  for (const [start,end] of Core.highlightRanges(text,query,tag)) {
    html += esc(text.slice(offset,start)) + '<mark>' + esc(text.slice(start,end)) + '</mark>';
    offset = end;
  }
  return html + esc(text.slice(offset));
}

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
reducedMotion.addEventListener('change', () => {
  if (!reducedMotion.matches) return;
  for (const animation of document.getAnimations()) animation.cancel();
  for (const button of document.querySelectorAll('.press-wave')) button.classList.remove('press-wave');
});

function pressWave(event) {
  if (reducedMotion.matches || event.button !== 0) return;
  const button = event.target.closest('button:enabled:not(.site), .quick-item');
  if (!button) return;
  button.classList.remove('press-wave');
  const rect = button.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const keyboard = event.type === 'click';
  button.style.setProperty('--press-x', keyboard ? '50%' : `${100 * (event.clientX - rect.left) / rect.width}%`);
  button.style.setProperty('--press-y', keyboard ? '50%' : `${100 * (event.clientY - rect.top) / rect.height}%`);
  button.classList.add('press-wave');
  // 按下即隐藏的按钮可能还没绘制首帧，不会收到 animationcancel。
  requestAnimationFrame(() => {
    if (!button.getClientRects().length) button.classList.remove('press-wave');
  });
}

document.addEventListener('pointerdown', pressWave, {passive:true});
document.addEventListener('click', event => { if (!event.detail) pressWave(event); }, true);
function clearPress(event) {
  if (event.animationName === 'press-wave') event.target.classList.remove('press-wave');
}
document.addEventListener('animationend', clearPress);
document.addEventListener('animationcancel', event => {
  if (event.animationName === 'press-wave' && (reducedMotion.matches || !event.target.getClientRects().length)) clearPress(event);
});

function setBusy(button, busy) {
  button.disabled = busy;
  if (busy) button.setAttribute('aria-busy','true');
  else button.removeAttribute('aria-busy');
}

const SiteIcons = (() => {
  const iconRequests = new Map();
  const selectedIcons = new Map();
  const iconLifetime = 7 * 24 * 60 * 60 * 1000;
  const retryDelay = 5 * 60 * 1000;
  const maxIconSize = 256;
  const visible = new Set();
  let iconCache, lastOnline = 0;
  const readEnabled = () => JSON.parse(localStorage.getItem('home'))?.hdIcons !== false;
  let enabled = readEnabled();

  function render(item) {
    const host = item.host || Core.host(item.url);
    const brand = siteBrands.get(host);
    if (brand) return `<img class="site-icon" src="assets/sites/${brand}.png" loading="lazy" alt="">`;
    const safe = Core.safeUrl(item.url);
    const local = Store.native && safe ? chrome.runtime.getURL('_favicon/') + '?pageUrl=' + encodeURIComponent(item.url) + '&size=64' : '';
    if (!safe || !/\.[a-z][a-z0-9-]+$/.test(host) ||
        /\.(?:localhost|local|localdomain|lan|home|internal|corp|intranet|arpa|onion|test|invalid|example)$/.test(host)) {
      return local ? `<img class="site-icon" src="${esc(local)}" loading="lazy" alt="">` :
        `<span class="site-icon initial">${esc((host || item.title || '?')[0].toUpperCase())}</span>`;
    }
    return `<img is="opentag-icon" class="site-icon" data-host="${esc(host)}" data-local="${esc(local)}" alt="${esc(host[0].toUpperCase())}">`;
  }

  function iconDomain(host) {
    const labels = host.split('.');
    if (labels.length < 3 || !globalThis.Origin?.from) return host;
    // 由浏览器识别同站边界，避免把不同网站合并到 co.uk 等公共后缀。
    const origin = Origin.from('https://' + host);
    for (let i = labels.length - 2; i > 0; i--) {
      const domain = labels.slice(i).join('.');
      if (origin.isSameSite(Origin.from('https://' + domain))) return domain;
    }
    return host;
  }

  const observer = new IntersectionObserver(entries => {
    for (const {target,isIntersecting} of entries) {
      if (!isIntersecting || !target.isConnected || !target.dataset.hd) {
        visible.delete(target);
        continue;
      }
      visible.add(target);
      loadIcon(target);
    }
  });

  function stopLoading(image) {
    observer.unobserve(image);
    visible.delete(image);
    delete image.dataset.hd;
  }

  customElements.define('opentag-icon',class extends HTMLImageElement {
    connectedCallback() {
      this.refresh();
    }
    disconnectedCallback() {
      stopLoading(this);
    }
    refresh() {
      const {host,local} = this.dataset;
      // 搜索结果会随输入重绘，直接显示已选图标，避免闪回首字母。
      const selected = enabled && selectedIcons.get(host);
      const domain = enabled && !selected && iconDomain(host);
      const brand = siteBrands.get(domain);
      if (!enabled || selected || brand) {
        stopLoading(this);
        this.show(brand ? `assets/sites/${brand}.png` : selected || local);
        return;
      }
      this.dataset.hd = domain === host ? domain : domain + ' ' + host;
      this.show('');
      observer.observe(this);
    }
    show(src) {
      this.classList.toggle('initial',!src);
      this.alt = src ? '' : this.dataset.host[0].toUpperCase();
      if (src) this.src = src;
      else this.removeAttribute('src');
    }
  },{extends:'img'});

  function sync() {
    const next = readEnabled();
    if (next === enabled) return;
    enabled = next;
    for (const image of document.querySelectorAll('img[is="opentag-icon"]')) image.refresh();
  }
  window.addEventListener('storage',event => { if (event.key === 'home') sync(); });
  window.addEventListener('online',() => {
    lastOnline = Date.now();
    for (const image of visible) loadIcon(image);
  });

  function isVisible(image) {
    return visible.has(image) && !image.closest('[inert],[hidden],dialog:not([open])');
  }

  async function loadIcon(image) {
    const best = await bestIcon(image.dataset.hd.split(' '),iconForHost,() => isVisible(image));
    if (!isVisible(image)) return;
    image.show(best ? best.src : image.dataset.local);
    if (best) {
      selectedIcons.set(image.dataset.host,best.src);
      stopLoading(image);
    }
  }

  async function bestIcon(sources,load,needed) {
    let best;
    for (const source of sources) {
      if (!needed()) return;
      const candidate = await load(source);
      // 同尺寸保留先查的主域名或首选图源。两个服务输出的上限均为 256px。
      if (candidate && (!best || candidate.size > best.size)) best = candidate;
      if (best?.size >= maxIconSize) break;
    }
    return best;
  }

  async function iconForHost(host) {
    if (!iconRequests.has(host)) {
      // 首页、管理页和网页内的快捷搜索共享同一把域名锁。
      const request = navigator.locks.request('opentag-icon:' + host,() => fetchIcon(host));
      iconRequests.set(host,request.then(icon => icon && {size:icon.size,src:URL.createObjectURL(icon.blob)}).catch(() => null));
    }
    const result = await iconRequests.get(host);
    if (!result) iconRequests.delete(host);
    return result;
  }

  async function fetchIcon(host) {
    iconCache ??= window.caches?.open('opentag-icons').catch(() => null);
    const cache = await iconCache;
    const key = 'https://' + host + '/';
    const cached = await cache?.match(key).catch(() => null);
    const cachedAt = Number(cached?.headers.get('X-Cached-At'));
    // 暂存查空结果，避免每次输入搜索词都重新查询同一域名。恢复联网后允许立即重试。
    if (cached?.status === 204 && cachedAt > lastOnline && Date.now() - cachedAt < retryDelay) return;
    const previous = cached?.status === 200 && {size:Number(cached.headers.get('X-Icon-Size')),blob:await cached.blob()};
    if (previous?.size && Date.now() - cachedAt < iconLifetime) return previous;

    const domain = encodeURIComponent(host);
    const urls = ['https://icon.horse/icon/' + domain + '?fallback=404','https://icon0.eu/domain/' + domain + '?sz=' + maxIconSize];
    const needed = () => Array.from(visible).some(image => isVisible(image) && image.dataset.hd.split(' ').includes(host));
    const candidate = await bestIcon(urls,url => fetchIconImage(url).catch(() => null),needed);
    if (!candidate) {
      if (!previous && navigator.onLine && needed()) {
        const empty = new Response(null,{status:204,headers:{'X-Cached-At':Date.now()}});
        await cache?.put(key,empty).catch(() => {});
      }
      return previous;
    }
    const best = previous && previous.size > candidate.size ? previous : candidate;
    const headers = {'X-Cached-At':Date.now(),'X-Icon-Size':best.size};
    await cache?.put(key,new Response(best.blob,{headers})).catch(() => {});
    return best;
  }

  async function fetchIconImage(url) {
    const response = await fetch(url,{
      credentials:'omit', referrerPolicy:'no-referrer', redirect:'error', signal:AbortSignal.timeout(4000)
    });
    if (!response.ok || response.headers.get('X-Icon-Fallback') === 'true' || response.headers.get('X-Icons-Fallback') === '1') return;
    const blob = await response.blob();
    if (blob.type !== 'image/png') return;
    const image = await createImageBitmap(blob);
    // 放大后的 PNG 不能按输出尺寸参与比较。
    const source = response.headers.get('X-Icon-Source-Size');
    const original = source && source !== 'vector' ? source.split('x').map(Number) : [];
    const size = Math.min(image.width,image.height,...original);
    image.close();
    if (size >= 32) return {size,blob};
  }

  return {render,sync,get enabled() { return enabled; }};
})();
const siteIcon = SiteIcons.render;

async function confirmAI(settings, purpose, signal, count, previewText) {
  const target = purpose === 'models' ? AI.apiUrl(settings, 'models') : AI.endpoint(settings);
  const domain = `${target.protocol}//${target.hostname.toLowerCase()}`;
  const once = purpose === 'audit' || purpose === 'capture' || purpose === 'trial';
  if (!once && (await Store.aiConsents()).includes(domain) && await AI.hasAccess(target)) return !signal.aborted;
  if (signal.aborted) return false;
  const fields = t('consentFieldsBase') + (settings.useFolderContext ? t('consentFieldsFolder') : '');
  const notices = {
    models: t('noticeModels'),
    test: t('noticeTest'),
    manual: t('noticeManual', { count, fields }),
    trial: t('noticeTrial', { count, fields }),
    capture: t('noticeCapture', { fields }),
    audit: t('noticeAudit', { count }),
    auto: t('noticeAuto', { fields })
  };
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-labelledby','consent-heading');
  dialog.innerHTML = `<form method="dialog"><div class="modal-body stack">
    <h2 id="consent-heading">${esc(purpose === 'auto' ? t('confirmAutoTitle') : t('confirmSendTitle'))}</h2>
    <div class="hint">${esc(t('recipient'))}<strong>${esc(domain)}</strong></div>
    <p>${esc(notices[purpose])}</p>
    ${previewText ? `<p class="hint">${esc(previewText)}</p>` : ''}
    <p class="muted">${settings.key ? esc(t('consentKeyNote')) : ''}${esc(t('consentDataNote'))}<a class="accent" href="docs/privacy.html" target="_blank" rel="noopener noreferrer">${esc(t('privacyPolicyShort'))}</a></p>
    <p class="muted">${esc(t(once ? 'consentSingleUse' : 'consentOnceDomain'))}</p>
    </div><div class="modal-foot"><button class="btn secondary" autofocus>${esc(t('cancel'))}</button>
    <button class="btn primary" value="allow">${esc(purpose === 'auto' ? t('agreeAndEnable') : t('agreeAndSend'))}</button></div></form>`;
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
    if (approved && !once) await Store.grantAiConsent(domain);
    return approved && !signal.aborted;
  } finally {
    signal.removeEventListener('abort', cancel);
    dialog.remove();
  }
}

function bindBackup({show,notify,report,imported}) {
  const exportBtn = document.querySelector('#backup-export');
  const importBtn = document.querySelector('#backup-import');
  const backupFile = document.querySelector('#backup-file');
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
    finally {
      setBusy(exportBtn, false);
      exportBtn.focus({preventScroll:true});
    }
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
          await imported(outcome);
          notify(outcome.unmatched ? t('backupImportedUnmatched', outcome) : t('backupImported', outcome));
        }
      });
    } catch (error) { report(error); }
    finally {
      setBusy(importBtn, false);
      importBtn.focus({preventScroll:true});
    }
  };
}

function bindPageSuggestions(form, {url, context}, {signal, library, config, id}) {
  const excerpt = context?.excerpt;
  const fields = form.elements;
  const buttons = form.querySelectorAll('#page-local, #page-ai');
  for (const button of buttons) button.onclick = () => suggest(button.id === 'page-ai');
  return suggest;

  async function suggest(remote) {
    const errorBox = form.querySelector('[role=alert]');
    if (fields.url && fields.url.value.trim() !== url) {
      errorBox.textContent = t('captureUrlChanged');
      return;
    }
    const parentId = fields.parentId.value;
    const page = {id, title:fields.title.value, host:Core.host(url), parentId, excerpt,
      folder:fields.parentId.selectedOptions[0]?.textContent};
    const settings = {...config, allowNewCategories:false, usePageContext:true};
    const save = form.querySelector('[type=submit]');
    errorBox.textContent = '';
    save.disabled = true;
    for (const entry of buttons) entry.disabled = true;
    try {
      let answer;
      if (remote) {
        if (!await confirmAI(settings,excerpt ? 'capture' : 'manual',signal,1,excerpt)) return;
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
      if (!signal.aborted) errorBox.textContent = error.message;
    } finally {
      save.disabled = false;
      for (const entry of buttons) entry.disabled = false;
    }
  }
}
