const Store = (() => {
  const native = location.protocol === 'chrome-extension:';
  const defaults = () => ({ meta: {}, categories: [...Core.categories], bin: [], ...(!native && demoLibrary()) });
  const key = 'opentag-library';

  async function read() {
    const data = native ? (await chrome.storage.local.get(key))[key] : JSON.parse(localStorage.getItem(key));
    if (data) return data;
    const initial = defaults();
    if (!native) await save(initial);
    return initial;
  }

  function save(data) {
    if (native) return chrome.storage.local.set({ [key]: data });
    localStorage.setItem(key, JSON.stringify(data));
  }

  function change(edit) {
    return navigator.locks.request(key, async () => {
      const data = await read();
      const result = await edit(data);
      await save(data);
      return result;
    });
  }

  function snapshot() {
    return navigator.locks.request(key, { mode: 'shared' }, () => load());
  }

  async function load(data) {
    data ||= await read();
    const locations = [];
    const items = [];
    const roots = native ? (await chrome.bookmarks.getTree())[0].children : demoTree(data.demo);
    function walk(node, folder, locked, folderIds = []) {
      const readOnly = locked || !!node.unmodifiable;
      if (node.url !== undefined) {
        const meta = data.meta[node.id];
        items.push({ tags: [], category: '', note: '', star: false, openCount: 0, ...meta, id: node.id,
          lastOpened: Math.max(meta?.lastOpened || 0, node.dateLastUsed || 0),
          title: node.title, url: node.url, parentId: node.parentId, dateAdded: node.dateAdded || 0,
          folder, folderIds, order: items.length, host: Core.host(node.url), readOnly });
      } else {
        const title = node.title || t('unnamedFolder');
        const path = [folder, title].filter(Boolean).join(' / ');
        const ids = [...folderIds, node.id];
        locations.push({ id: node.id, title, path, readOnly, ancestors: folderIds });
        for (const child of node.children || []) walk(child, path, readOnly, ids);
      }
    }
    for (const root of roots) walk(root, '', false);
    const folders = locations.filter(folder => !folder.readOnly);
    return { items, locations, folders, categories: data.categories, bin: data.bin };
  }

  function patch(data, id, values) {
    const previous = data.meta[id];
    if (previous?.autoTagged && (
      (values.tags && JSON.stringify(values.tags) !== JSON.stringify(previous.tags)) ||
      ('category' in values && values.category !== (previous.category || ''))
    )) delete previous.autoTagged;
    data.meta[id] = { ...previous, ...values };
  }

  function recordOpen(id) {
    const lastOpened = Date.now();
    return change(data => {
      const previous = data.meta[id];
      patch(data, id, { openCount: (previous?.openCount || 0) + 1, lastOpened });
    });
  }

  async function current(data, item) {
    const node = native ? (await chrome.bookmarks.get(item.id))[0] : data.demo.find(record => record.id === item.id);
    if (!node || node.url !== item.url || node.title !== item.title || node.parentId !== item.parentId) {
      throw new Error(t('bookmarkChangedError'));
    }
    return node;
  }

  async function pageForBookmark(tab) {
    if (!Core.safeUrl(tab?.url)) throw new Error(t('pageUnavailable'));
    const page = {title:tab.title, url:tab.url};
    const {ai} = await chrome.storage.local.get('ai');
    if (ai?.capturePage !== false) {
      const [injection] = await chrome.scripting.executeScript({
        target:{tabId:tab.id}, func:readPageContext, args:[tab.url]
      }).catch(() => []);
      page.context = injection?.result;
    }
    return page;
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

  async function create(data, fields) {
    if (native) return chrome.bookmarks.create(fields);
    const node = { ...fields, id: crypto.randomUUID(), dateAdded: Date.now() };
    data.demo.push(node);
    return node;
  }

  function edit(item, fields, metadata) {
    return change(async data => {
      let id = item?.id;
      if (!item) {
        id = (await create(data, fields)).id;
      } else if (!item.readOnly) {
        const node = await current(data, item);
        if (!native) Object.assign(node, fields);
        else {
          const changes = {};
          if (item.title !== fields.title) changes.title = fields.title;
          if (item.url !== fields.url) changes.url = fields.url;
          if (Object.keys(changes).length) await chrome.bookmarks.update(id, changes);
          if (fields.parentId !== item.parentId) await chrome.bookmarks.move(id, { parentId: fields.parentId });
        }
      }
      patch(data, id, metadata);
    });
  }

  function remove(items) {
    return change(async data => {
      const backups = items.filter(item => !item.readOnly).map(item => ({ ...item, token: crypto.randomUUID(), deleted: Date.now() }));
      if (native) await save({ ...data, bin: [...backups, ...data.bin] });
      const removed = [];
      for (const item of backups) {
        try {
          await current(data, item);
          if (native) await chrome.bookmarks.remove(item.id);
          else data.demo = data.demo.filter(node => node.id !== item.id);
          delete data.meta[item.id];
          removed.push(item);
        } catch { continue; }
      }
      data.bin.unshift(...removed);
      return removed.length;
    });
  }

  function restore(tokens, folders) {
    return change(async data => {
      let count = 0;
      for (const item of data.bin.filter(record => tokens.has(record.token))) {
        const parentId = folders.find(folder => folder.id === item.parentId)?.id || folders[0]?.id;
        try {
          const node = await create(data, { title: item.title, url: item.url, parentId });
          const {tags, category, note, star, openCount = 0, lastOpened = 0} = item;
          patch(data, node.id, {tags, category, note, star, openCount, lastOpened, restored:true, autoTagged:!!item.autoTagged});
          data.bin = data.bin.filter(record => record.token !== item.token);
          count++;
        } catch { continue; }
      }
      return count;
    });
  }

  function idbResult(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function deviceKey() {
    const open = indexedDB.open('opentag-credentials', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('keys');
    const database = await idbResult(open);
    try {
      const saved = await idbResult(database.transaction('keys').objectStore('keys').get('model'));
      if (saved) return saved;
      const generated = await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
      const transaction = database.transaction('keys','readwrite');
      await new Promise((resolve, reject) => {
        transaction.oncomplete = resolve;
        transaction.onabort = () => reject(transaction.error);
        transaction.objectStore('keys').add(generated,'model');
      });
      return generated;
    } finally { database.close(); }
  }

  async function protectKey(ai) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoder = new TextEncoder();
    const algorithm = {name:'AES-GCM',iv,additionalData:encoder.encode(ai.endpoint)};
    const encrypted = await crypto.subtle.encrypt(algorithm,await deviceKey(),encoder.encode(ai.key));
    ai.protectedKey = {iv:[...iv], data:[...new Uint8Array(encrypted)]};
    ai.key = '';
  }

  async function settings(value) {
    if (!native) {
      if (value) sessionStorage.setItem('ai', JSON.stringify(value));
      return JSON.parse(sessionStorage.getItem('ai'));
    }
    return navigator.locks.request('opentag-ai', async () => {
      if (value) {
        const {rememberKey, ...ai} = value;
        if (ai.key && rememberKey) {
          await protectKey(ai);
        } else if (ai.key) {
          ai.sessionKeyId = crypto.randomUUID();
          await chrome.storage.session.set({aiKey: {id: ai.sessionKeyId, key: ai.key}});
          ai.key = '';
        }
        await chrome.storage.local.set({ai});
        if (!ai.sessionKeyId) await chrome.storage.session.remove('aiKey');
        return value;
      }
      const {ai} = await chrome.storage.local.get('ai');
      if (!ai) return;
      try {
        if (ai.sessionKeyId) {
          const {aiKey} = await chrome.storage.session.get('aiKey');
          ai.key = aiKey?.id === ai.sessionKeyId ? aiKey.key : '';
          ai.keyUnavailable = !ai.key;
        } else if (ai.protectedKey) {
          const {iv,data} = ai.protectedKey;
          const algorithm = {name:'AES-GCM',iv:new Uint8Array(iv),additionalData:new TextEncoder().encode(ai.endpoint)};
          const decrypted = await crypto.subtle.decrypt(algorithm,await deviceKey(),new Uint8Array(data));
          ai.key = new TextDecoder().decode(decrypted);
        } else if (ai.key) {
          const migrated = {...ai};
          await protectKey(migrated);
          await chrome.storage.local.set({ai:migrated});
        }
      } catch {
        ai.key = '';
        ai.keyUnavailable = true;
      }
      return ai;
    });
  }

  const aiConsentsKey = 'aiConsentedDomains';
  async function aiConsents() {
    const raw = native ? (await chrome.storage.local.get(aiConsentsKey))[aiConsentsKey] : JSON.parse(localStorage.getItem(aiConsentsKey) || '[]');
    return Array.isArray(raw) ? raw : [];
  }

  async function grantAiConsent(domain) {
    const list = await aiConsents();
    if (list.includes(domain)) return list;
    const next = [...list, domain];
    if (native) await chrome.storage.local.set({ [aiConsentsKey]: next });
    else localStorage.setItem(aiConsentsKey, JSON.stringify(next));
    return next;
  }

  async function clearAiConsents() {
    if (native) await chrome.storage.local.remove([aiConsentsKey, 'modelListConsent']);
    else {
      localStorage.removeItem(aiConsentsKey);
      sessionStorage.removeItem('modelListConsent');
    }
  }

  const platform = navigator.userAgentData?.platform || navigator.platform || navigator.userAgent;
  const isMac = /Mac|iPhone|iPad|iPod/i.test(platform);
  const copyModifiers = isMac
    ? { metaKey: '⌘', altKey: '⌥', ctrlKey: '⌃', shiftKey: '⇧' }
    : { altKey: 'Alt+', ctrlKey: 'Ctrl+', shiftKey: 'Shift+' };
  const copyModifierNames = isMac
    ? { metaKey: 'Command (⌘) + Return', altKey: 'Option (⌥) + Return', ctrlKey: 'Control (⌃) + Return', shiftKey: 'Shift (⇧) + Return' }
    : { altKey: 'Alt+Enter', ctrlKey: 'Ctrl+Enter', shiftKey: 'Shift+Enter' };
  const defaultCopyModifier = isMac ? 'metaKey' : /\bWin(?:dows|32|64)\b/i.test(platform) ? 'altKey' : 'ctrlKey';
  const newTabModifier = key => key === 'shiftKey' ? 'altKey' : 'shiftKey';

  async function quickCopyModifier(value) {
    const name = 'quickCopyModifier';
    if (value !== undefined) {
      if (!Object.hasOwn(copyModifiers, value)) return;
      if (native) await chrome.storage.local.set({[name]:value});
      else localStorage.setItem(name, value);
      return value;
    }
    const saved = native ? (await chrome.storage.local.get(name))[name] : localStorage.getItem(name);
    return Object.hasOwn(copyModifiers, saved) ? saved : defaultCopyModifier;
  }

  async function quickOptions(value) {
    if (value) {
      const updates = {};
      if (['all', 'current', 'off'].includes(value.tabScope)) updates.tabScope = value.tabScope;
      if (typeof value.openHomeOnFailure === 'boolean') updates.openHomeOnFailure = value.openHomeOnFailure;
      if (['currentTab', 'newForegroundTab', 'newBackgroundTab', 'off'].includes(value.omnibox)) updates.omnibox = value.omnibox;
      if (native) await chrome.storage.local.set(updates);
      else for (const [name, option] of Object.entries(updates)) localStorage.setItem(name, option);
    }
    const defaults = {tabScope:'all', omnibox:'currentTab', openHomeOnFailure:true};
    if (native) return chrome.storage.local.get(defaults);
    return {
      tabScope: localStorage.getItem('tabScope') || defaults.tabScope,
      openHomeOnFailure: localStorage.getItem('openHomeOnFailure') !== 'false',
      omnibox: localStorage.getItem('omnibox') || defaults.omnibox
    };
  }

  const quickOpacityKey = 'quickBgOpacity';
  const defaultQuickOpacity = 50;
  function clampQuickOpacity(value) {
    const parsed = Math.round(Number(value));
    return Number.isFinite(parsed) ? Math.min(100, Math.max(40, parsed)) : defaultQuickOpacity;
  }

  async function quickOpacity(value) {
    if (value !== undefined) {
      const clamped = clampQuickOpacity(value);
      if (native) await chrome.storage.local.set({ [quickOpacityKey]: clamped });
      else localStorage.setItem(quickOpacityKey, String(clamped));
      return clamped;
    }
    const saved = native ? (await chrome.storage.local.get(quickOpacityKey))[quickOpacityKey] : localStorage.getItem(quickOpacityKey);
    return saved == null ? defaultQuickOpacity : clampQuickOpacity(saved);
  }

  const languageKey = 'language';
  async function language(value) {
    if (value !== undefined) {
      const normalized = I18n.set(value);
      if (native) await chrome.storage.local.set({ [languageKey]: normalized });
      return normalized;
    }
    if (native) {
      const saved = (await chrome.storage.local.get(languageKey))[languageKey];
      if (saved) return I18n.set(saved);
    }
    return I18n.pref();
  }

  const themeKey = 'theme';
  const themeLocalKey = 'opentag-theme';
  const darkQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
  let themePref = 'auto';
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(themeLocalKey);
      if (saved === 'light' || saved === 'dark' || saved === 'auto') themePref = saved;
    }
  } catch {}

  function resolveTheme(pref = themePref) {
    return pref === 'dark' || (pref === 'auto' && !!darkQuery?.matches) ? 'dark' : 'light';
  }

  function applyTheme(pref = themePref) {
    const mode = resolveTheme(pref);
    if (typeof document !== 'undefined') document.documentElement.dataset.theme = mode;
    return mode;
  }

  async function theme(value) {
    if (value !== undefined) {
      const next = value === 'light' || value === 'dark' ? value : 'auto';
      themePref = next;
      try { if (typeof localStorage !== 'undefined') localStorage.setItem(themeLocalKey, next); } catch {}
      if (native) await chrome.storage.local.set({ [themeKey]: next });
      applyTheme(next);
      return next;
    }
    if (native) {
      const saved = (await chrome.storage.local.get(themeKey))[themeKey];
      if (saved === 'light' || saved === 'dark' || saved === 'auto') {
        themePref = saved;
        try { if (typeof localStorage !== 'undefined') localStorage.setItem(themeLocalKey, saved); } catch {}
      }
    }
    applyTheme(themePref);
    return themePref;
  }

  applyTheme(themePref);
  darkQuery?.addEventListener('change', () => { if (themePref === 'auto') applyTheme('auto'); });
  if (native && typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener(changes => {
      if (changes[themeKey]?.newValue) {
        themePref = changes[themeKey].newValue;
        try { if (typeof localStorage !== 'undefined') localStorage.setItem(themeLocalKey, themePref); } catch {}
        applyTheme(themePref);
      }
    });
  }

  function watchInterface(onTheme, onLanguage) {
    window.addEventListener('storage', ({key, newValue}) => {
      if (key === themeLocalKey) {
        themePref = newValue || 'auto';
        applyTheme();
        onTheme();
      } else if (key === I18n.storageKey && newValue !== I18n.pref()) {
        I18n.set(newValue);
        onLanguage();
      }
    });
  }

  const backupExtension = '.otbak';
  const backupMagic = new Uint8Array([0x4f, 0x54, 0x42, 0x41, 0x4b, 0x30, 0x31, 0x00]); // "OTBAK01\0"
  const maxBackupFileBytes = 20 * 1024 * 1024;
  const maxBackupDecodedBytes = 50 * 1024 * 1024;

  async function transformBytes(bytes, stream, maxBytes) {
    const writer = stream.writable.getWriter();
    const reader = stream.readable.getReader();
    const writeDone = writer.write(bytes).then(() => writer.close(), () => {});
    const chunks = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (maxBytes && total > maxBytes) {
          await reader.cancel().catch(() => {});
          throw new Error(t('backupTooLarge'));
        }
        chunks.push(value);
      }
      await writeDone;
    } finally {
      reader.releaseLock();
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return merged;
  }

  function gzipBytes(bytes) {
    return transformBytes(bytes, new CompressionStream('gzip'), 0);
  }

  function gunzipBytes(bytes) {
    return transformBytes(bytes, new DecompressionStream('gzip'), maxBackupDecodedBytes);
  }

  async function encodeBackup(payload) {
    const raw = new TextEncoder().encode(JSON.stringify(payload));
    const compressed = await gzipBytes(raw);
    const out = new Uint8Array(backupMagic.length + compressed.length);
    out.set(backupMagic, 0);
    out.set(compressed, backupMagic.length);
    return out;
  }

  async function decodeBackup(buffer) {
    if (!(buffer instanceof ArrayBuffer)) throw new Error(t('backupInvalidFile'));
    if (buffer.byteLength > maxBackupFileBytes) throw new Error(t('backupTooLarge'));
    const bytes = new Uint8Array(buffer);
    if (bytes.length <= backupMagic.length) throw new Error(t('backupInvalidFile'));
    for (let i = 0; i < backupMagic.length; i++) {
      if (bytes[i] !== backupMagic[i]) throw new Error(t('backupInvalidFile'));
    }
    let payload;
    try {
      const inflated = await gunzipBytes(bytes.subarray(backupMagic.length));
      payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(inflated));
    } catch (error) {
      if (error?.message === t('backupTooLarge')) throw error;
      throw new Error(t('backupInvalidFile'));
    }
    if (!payload || payload.format !== 'opentag-backup' || payload.schemaVersion !== 1 ||
        !payload.library || typeof payload.library !== 'object' ||
        !Array.isArray(payload.library.bookmarks) || !Array.isArray(payload.library.categories) ||
        !payload.settings || typeof payload.settings !== 'object') {
      throw new Error(t('backupInvalidFile'));
    }
    return payload;
  }

  function sanitizeBookmarkEntry(entry) {
    if (!entry || typeof entry !== 'object' || typeof entry.url !== 'string' || !Core.safeUrl(entry.url)) return null;
    const rawTags = Array.isArray(entry.tags) ? entry.tags : typeof entry.tags === 'string' ? Core.tags(entry.tags) : [];
    const tags = Core.tags(rawTags).filter(Core.validName);
    const rawCat = typeof entry.category === 'string' ? entry.category.trim() : '';
    const category = rawCat && rawCat !== '未分类' && rawCat.toLowerCase() !== 'uncategorized' && Core.validName(rawCat) ? rawCat : '';
    const note = typeof entry.note === 'string' ? entry.note.trim().slice(0, 500) : '';
    const openCount = Number.isInteger(entry.openCount) && entry.openCount > 0 ? entry.openCount : 0;
    const lastOpened = Number.isFinite(entry.lastOpened) && entry.lastOpened > 0 ? Math.round(entry.lastOpened) : 0;
    return {
      url: entry.url,
      title: typeof entry.title === 'string' ? entry.title : '',
      folder: typeof entry.folder === 'string' ? entry.folder : '',
      tags,
      category,
      note,
      star: Boolean(entry.star),
      autoTagged: entry.autoTagged === true,
      openCount,
      lastOpened
    };
  }

  function sanitizeCategories(list) {
    const result = [];
    const seen = new Set();
    for (const raw of Array.isArray(list) ? list : []) {
      if (typeof raw !== 'string') continue;
      const name = raw.trim();
      if (!name || name === '未分类' || name.toLowerCase() === 'uncategorized' || !Core.validName(name)) continue;
      const k = Core.nameKey(name);
      if (seen.has(k)) continue;
      seen.add(k);
      result.push(name);
    }
    return result;
  }

  function sanitizeBinEntry(entry) {
    const base = sanitizeBookmarkEntry(entry);
    if (!base) return null;
    return {
      ...base,
      token: typeof entry.token === 'string' && entry.token ? entry.token : crypto.randomUUID(),
      parentId: typeof entry.parentId === 'string' ? entry.parentId : '',
      deleted: Number.isFinite(entry.deleted) && entry.deleted > 0 ? Math.round(entry.deleted) : Date.now()
    };
  }

  function nonSecretAiSettings(ai) {
    const src = ai && typeof ai === 'object' ? ai : {};
    return {
      remote: Boolean(src.remote),
      endpoint: typeof src.endpoint === 'string' ? src.endpoint : '',
      model: typeof src.model === 'string' ? src.model : '',
      prompt: typeof src.prompt === 'string' ? src.prompt : '',
      allowNewCategories: src.allowNewCategories !== false,
      useFolderContext: Boolean(src.useFolderContext),
      capturePage: src.capturePage !== false,
      autoTag: ['local', 'remote', 'off'].includes(src.autoTag) ? src.autoTag : 'local'
    };
  }

  async function exportBackup() {
    const [library, ai, curTheme, curLang, curOpacity, curCopyMod, curQuickOptions] = await Promise.all([
      load(),
      settings(),
      theme(),
      language(),
      quickOpacity(),
      quickCopyModifier(),
      quickOptions()
    ]);
    const layout = typeof localStorage !== 'undefined' && localStorage.getItem('layout') === 'list' ? 'list' : 'grid';
    const bookmarks = [];
    for (const item of library.items) {
      if (!item.tags.length && !item.category && !item.note && !item.star && !item.openCount && !item.lastOpened) continue;
      bookmarks.push({
        url: item.url,
        title: item.title,
        folder: item.folder,
        tags: [...item.tags],
        category: item.category || '',
        note: item.note || '',
        star: Boolean(item.star),
        ...(item.autoTagged && {autoTagged:true}),
        openCount: item.openCount || 0,
        lastOpened: item.lastOpened || 0
      });
    }
    const bin = library.bin.map(sanitizeBinEntry).filter(Boolean);
    const categories = [...library.categories];
    const now = new Date();
    const payload = {
      format: 'opentag-backup',
      schemaVersion: 1,
      appVersion: version,
      exportedAt: now.toISOString(),
      library: { categories, bookmarks, bin },
      settings: {
        theme: curTheme,
        language: curLang,
        layout,
        quickOpacity: curOpacity,
        quickCopyModifier: curCopyMod,
        quickOptions: curQuickOptions,
        ai: nonSecretAiSettings(ai)
      }
    };
    const bytes = await encodeBackup(payload);
    const pad = n => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    return {
      bytes,
      filename: `opentag-backup-${stamp}${backupExtension}`,
      summary: { bookmarks: bookmarks.length, categories: categories.length, bin: bin.length }
    };
  }

  async function parseBackup(file) {
    if (!file || typeof file.arrayBuffer !== 'function') throw new Error(t('backupInvalidFile'));
    if (typeof file.size === 'number' && file.size > maxBackupFileBytes) throw new Error(t('backupTooLarge'));
    const payload = await decodeBackup(await file.arrayBuffer());
    const bookmarks = payload.library.bookmarks.map(sanitizeBookmarkEntry).filter(Boolean);
    const categories = sanitizeCategories(payload.library.categories);
    const bin = Array.isArray(payload.library.bin) ? payload.library.bin.map(sanitizeBinEntry).filter(Boolean) : [];
    return {
      payload,
      summary: {
        bookmarks: bookmarks.length,
        categories: categories.length,
        bin: bin.length,
        exportedAt: payload.exportedAt || '',
        appVersion: payload.appVersion || ''
      }
    };
  }

  async function importBackup(payload, { mode = 'merge', includeBin = true, includeSettings = true } = {}) {
    if (!payload || payload.format !== 'opentag-backup' || payload.schemaVersion !== 1 || !payload.library) {
      throw new Error(t('backupInvalidFile'));
    }
    const entries = payload.library.bookmarks.map(sanitizeBookmarkEntry).filter(Boolean);
    const importedCategories = sanitizeCategories(payload.library.categories);
    const importedBin = includeBin && Array.isArray(payload.library.bin)
      ? payload.library.bin.map(sanitizeBinEntry).filter(Boolean) : [];
    const exactMap = new Map();
    const urlMap = new Map();
    for (const entry of entries) {
      const exactKey = `${entry.url}\0${entry.title}`;
      if (!exactMap.has(exactKey)) exactMap.set(exactKey, entry);
      if (!urlMap.has(entry.url)) urlMap.set(entry.url, entry);
    }

    const result = await change(async data => {
      const latest = await load(data);
      const replaceMode = mode === 'replace';
      const catByKey = new Map();
      if (replaceMode) {
        data.categories = [...importedCategories];
      }
      for (const name of data.categories) catByKey.set(Core.nameKey(name), name);
      if (!replaceMode) {
        for (const name of importedCategories) {
          const k = Core.nameKey(name);
          if (!catByKey.has(k)) {
            data.categories.push(name);
            catByKey.set(k, name);
          }
        }
      }

      const ensureCategory = raw => {
        if (!raw) return '';
        const k = Core.nameKey(raw);
        if (!catByKey.has(k)) {
          data.categories.push(raw);
          catByKey.set(k, raw);
        }
        return catByKey.get(k);
      };

      let matched = 0;
      const matchedUrls = new Set();
      for (const item of latest.items) {
        const entry = exactMap.get(`${item.url}\0${item.title}`) || urlMap.get(item.url);
        if (!entry) {
          if (replaceMode && item.category) ensureCategory(item.category);
          continue;
        }
        matched++;
        matchedUrls.add(entry.url);
        if (replaceMode) {
          const cat = ensureCategory(entry.category);
          patch(data, item.id, {
            tags: [...entry.tags],
            autoTagged: entry.autoTagged,
            category: cat,
            note: entry.note,
            star: entry.star,
            openCount: entry.openCount,
            lastOpened: entry.lastOpened
          });
        } else {
          const cat = item.category ? ensureCategory(item.category) : ensureCategory(entry.category);
          patch(data, item.id, {
            tags: Core.mergeTags(item.tags, entry.tags),
            autoTagged: item.tags.length ? !!item.autoTagged : entry.autoTagged,
            category: cat,
            note: item.note || entry.note,
            star: Boolean(item.star || entry.star),
            openCount: Math.max(item.openCount || 0, entry.openCount || 0),
            lastOpened: Math.max(item.lastOpened || 0, entry.lastOpened || 0)
          });
        }
      }

      if (includeBin && Array.isArray(payload.library.bin)) {
        if (replaceMode) {
          data.bin = importedBin;
        } else {
          const seenTokens = new Set(data.bin.map(r => r.token));
          const seenUrlTime = new Set(data.bin.map(r => `${r.url}\0${r.deleted}`));
          for (const entry of importedBin) {
            if (seenTokens.has(entry.token) || seenUrlTime.has(`${entry.url}\0${entry.deleted}`)) continue;
            seenTokens.add(entry.token);
            seenUrlTime.add(`${entry.url}\0${entry.deleted}`);
            data.bin.push(entry);
          }
        }
      }

      const uniqueBackupUrls = new Set(entries.map(e => e.url));
      let unmatched = 0;
      for (const u of uniqueBackupUrls) {
        if (!matchedUrls.has(u)) unmatched++;
      }
      return { matched, unmatched, totalBackup: entries.length };
    });

    if (includeSettings && payload.settings && typeof payload.settings === 'object') {
      const s = payload.settings;
      if (['auto', 'light', 'dark'].includes(s.theme)) await theme(s.theme);
      if (['auto', 'zh', 'en'].includes(s.language)) await language(s.language);
      if (Number.isFinite(Number(s.quickOpacity))) await quickOpacity(s.quickOpacity);
      if (typeof s.quickCopyModifier === 'string' && Object.hasOwn(copyModifiers, s.quickCopyModifier)) {
        await quickCopyModifier(s.quickCopyModifier);
      }
      if (s.quickOptions) await quickOptions(s.quickOptions);
      if ((s.layout === 'grid' || s.layout === 'list') && typeof localStorage !== 'undefined') {
        localStorage.setItem('layout', s.layout);
      }
      if (s.ai && typeof s.ai === 'object') {
        const nextAi = nonSecretAiSettings(s.ai);
        const currentAi = await settings();
        const sameEndpoint = Boolean(nextAi.remote && currentAi?.endpoint && currentAi.endpoint === nextAi.endpoint && currentAi.key);
        const toSave = {
          ...nextAi,
          key: sameEndpoint ? currentAi.key : '',
          rememberKey: sameEndpoint ? !currentAi.sessionKeyId : false
        };
        if (toSave.autoTag === 'remote') {
          if (sameEndpoint && currentAi?.autoApproved) toSave.autoApproved = currentAi.autoApproved;
          else toSave.autoTag = 'local';
        }
        await settings(toSave);
      }
    }

    return { ...result, settingsRestored: includeSettings };
  }

  function watch(refresh) {
    if (native) {
      const api = chrome.bookmarks;
      for (const event of [api.onCreated, api.onRemoved, api.onChanged, api.onMoved, api.onChildrenReordered, api.onImportEnded]) event.addListener(refresh);
      chrome.storage.onChanged.addListener(changes => { if (changes[key] || changes.ai) refresh(); });
    } else window.addEventListener('storage', refresh);
  }

  const version = (native && chrome.runtime.getManifest?.().version) || '0.0.7.22';

  return { native, version, load, snapshot, change, patch, recordOpen, pageForBookmark, edit, remove, restore, settings, aiConsents, grantAiConsent, clearAiConsents,
    quickOptions, quickCopyModifier, copyModifiers, copyModifierNames, defaultCopyModifier, newTabModifier, quickOpacity, defaultQuickOpacity, language, theme, themePref: () => themePref, resolveTheme, applyTheme,
    exportBackup, parseBackup, importBackup, backupExtension, watch, watchInterface };
})();
