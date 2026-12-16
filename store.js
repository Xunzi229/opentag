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
    data.meta[id] = { ...data.meta[id], ...values };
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
          patch(data, node.id, {tags, category, note, star, openCount, lastOpened, restored:true});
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

  function watch(refresh) {
    if (native) {
      const api = chrome.bookmarks;
      for (const event of [api.onCreated, api.onRemoved, api.onChanged, api.onMoved, api.onChildrenReordered, api.onImportEnded]) event.addListener(refresh);
      chrome.storage.onChanged.addListener(changes => { if (changes[key] || changes.ai) refresh(); });
    } else window.addEventListener('storage', refresh);
  }

  const version = (native && chrome.runtime.getManifest?.().version) || '0.0.4.11';

  return { native, version, load, snapshot, change, patch, recordOpen, edit, remove, restore, settings, aiConsents, grantAiConsent, clearAiConsents,
    quickCopyModifier, copyModifiers, copyModifierNames, defaultCopyModifier, quickOpacity, defaultQuickOpacity, language, theme, themePref: () => themePref, resolveTheme, applyTheme, watch };
})();
