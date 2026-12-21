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

function pressWave(event) {
  if (reducedMotion.matches || event.button !== 0) return;
  const button = event.target.closest('button:enabled, .quick-item');
  if (!button) return;
  button.classList.remove('press-wave');
  const rect = button.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const keyboard = event.type === 'click';
  button.style.setProperty('--press-x', keyboard ? '50%' : `${100 * (event.clientX - rect.left) / rect.width}%`);
  button.style.setProperty('--press-y', keyboard ? '50%' : `${100 * (event.clientY - rect.top) / rect.height}%`);
  button.classList.add('press-wave');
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

function siteIcon(item) {
  const brand = siteBrands.get(item.host);
  let source = '';
  if (brand) source = `assets/sites/${brand}.png`;
  else if (Store.native && Core.safeUrl(item.url)) source = chrome.runtime.getURL('_favicon/') + '?pageUrl=' + encodeURIComponent(item.url) + '&size=64';
  return source ? `<img class="site-icon" src="${esc(source)}" loading="lazy" alt="">` : `<span class="site-icon initial">${esc((item.host || item.title || '?')[0].toUpperCase())}</span>`;
}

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
