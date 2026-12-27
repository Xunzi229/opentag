chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
importScripts('i18n.js', 'assets/pinyin-pro.js', 'core.js', 'store.js', 'ai.js', 'auto-tag.js', 'quick-overlay.js');
Store.language().catch(() => {});
chrome.storage.onChanged.addListener(changes => {
  if (changes.language?.newValue) I18n.set(changes.language.newValue);
});

const homeUrl = chrome.runtime.getURL('index.html');

async function openHome(tab) {
  const {windowId} = tab;
  const existing = tab.url === homeUrl ? tab : (await chrome.tabs.query({windowId})).find(entry => entry.url === homeUrl);
  if (!existing) return chrome.tabs.create({windowId, url:homeUrl});
  if (!existing.active) await chrome.tabs.update(existing.id, {active:true});
  await chrome.runtime.sendMessage({type:'focus-home', tabId:existing.id});
}

chrome.action.onClicked.addListener(openHome);

let opening = false;
let pendingOverlay;

async function showInTab(tab) {
  if (tab.url?.startsWith(chrome.runtime.getURL('library.html'))) {
    return chrome.runtime.sendMessage({type:'show-quick', tabId:tab.id});
  }
  const [opacity, theme] = await Promise.all([
    Store.quickOpacity().catch(() => Store.defaultQuickOpacity),
    Store.theme().catch(() => 'auto')
  ]);
  pendingOverlay = {tabId:tab.id, token:crypto.randomUUID()};
  try {
    const [injection] = await chrome.scripting.executeScript({
      target: {tabId:tab.id}, func: mountQuickOverlay,
      args: [chrome.runtime.getURL('quick.html'), pendingOverlay.token, opacity, theme]
    });
    return injection?.result;
  } finally {
    pendingOverlay = null;
  }
}

async function openQuickSearch(tab) {
  if (opening || !tab?.active) return;
  opening = true;
  try {
    if (tab.url === homeUrl) return await chrome.runtime.sendMessage({type:'focus-home', tabId:tab.id, shortcut:true});
    if (await showInTab(tab).catch(() => false)) return;
    const {openHomeOnFailure} = await Store.quickOptions();
    if (openHomeOnFailure) await openHome(tab);
  } finally {
    opening = false;
  }
}

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'quick-search') return;
  const active = tab?.active ? tab : (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0];
  await openQuickSearch(active);
});

async function quickTabs(incognito, windowId) {
  const {tabScope} = await Store.quickOptions();
  if (tabScope === 'off' || !await chrome.permissions.contains({permissions:['tabs']})) return [];
  const query = {url:['http://*/*', 'https://*/*']};
  if (tabScope === 'current') query.windowId = windowId;
  const tabs = await chrome.tabs.query(query);
  return tabs.filter(tab => tab.incognito === incognito);
}

async function openBookmark({id, url}, {windowId, incognito, disposition, tabId}) {
  const [node] = await chrome.bookmarks.get(id);
  if (node?.url !== url || !Core.safeUrl(url)) return false;
  const matches = disposition ? [] : (await quickTabs(incognito, windowId)).filter(tab => tab.url === url);
  const existing = matches.find(tab => tab.windowId === windowId) || matches[0];
  if (existing) {
    await chrome.tabs.update(existing.id, {active:true});
    await chrome.windows.update(existing.windowId, {focused:true});
  } else if (disposition === 'currentTab') {
    await chrome.tabs.update(tabId, {url});
  } else {
    const target = {url, active:disposition !== 'newBackgroundTab'};
    if (Number.isInteger(windowId)) target.windowId = windowId;
    await chrome.tabs.create(target);
  }
  await Store.recordOpen(id).catch(() => console.warn(t('openRecordFailed')));
  return true;
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL(''))) return;
  if (message?.type === 'authorize-quick') {
    const allowed = !!pendingOverlay && sender.frameId > 0 && sender.tab?.id === pendingOverlay.tabId &&
      sender.url === chrome.runtime.getURL('quick.html') && message.token === pendingOverlay.token;
    if (allowed) pendingOverlay = null;
    respond(allowed);
    return;
  }
  if (message?.type === 'quick-page') {
    Store.pageForBookmark(sender.tab).then(respond, () => respond(null));
    return true;
  }
  const incognito = sender.tab?.incognito ?? false;
  const windowId = sender.tab?.windowId;
  if (message?.type === 'quick-open-urls') {
    quickTabs(incognito, windowId).then(tabs => respond(tabs.map(tab => tab.url)), () => respond([]));
    return true;
  }
  if (message?.type !== 'open-bookmark') return;
  const disposition = message.forceNew || message.newTab === true ? 'newForegroundTab'
    : message.newTab === false && sender.url === homeUrl ? 'currentTab' : undefined;
  openBookmark(message, {windowId, incognito, disposition, tabId:sender.tab?.id}).then(respond, () => respond(false));
  return true;
});

let omniboxItems;

async function omniboxResults(query) {
  if (!query.trim()) return [];
  omniboxItems ||= Store.load().then(({items}) => items.filter(item => Core.safeUrl(item.url)));
  const items = await omniboxItems;
  const exact = items.find(item => item.url === query);
  return exact ? [exact] : Core.search(items, {query, filters:[], sort:'quick'});
}

function omniboxDescription(item) {
  const entities = {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;'};
  const escape = text => text.replace(/[&<>"']/g, char => entities[char]);
  return `${escape(item.title || item.host)} <dim>·</dim> <url>${escape(item.url)}</url>`;
}

async function suggestBookmarks(text, suggest) {
  const {omnibox} = await Store.quickOptions();
  const results = omnibox === 'off' ? [] : await omniboxResults(text).catch(() => []);
  const hint = omnibox === 'off' ? 'omniboxDisabled' : text.trim() ? 'quickNoMatch' : 'quickInputPlaceholder';
  const description = results.length ? omniboxDescription(results[0]) : t(hint);
  chrome.omnibox.setDefaultSuggestion({description});
  suggest?.(results.slice(1, 6).map(item => ({content:item.url, description:omniboxDescription(item)})));
}

chrome.omnibox.onInputStarted.addListener(() => suggestBookmarks(''));
chrome.omnibox.onInputChanged.addListener(suggestBookmarks);
chrome.omnibox.onInputCancelled.addListener(() => { omniboxItems = null; });
chrome.omnibox.onInputEntered.addListener(async (text, disposition) => {
  try {
    const {omnibox} = await Store.quickOptions();
    if (omnibox === 'off') return;
    const [item] = await omniboxResults(text);
    if (item) await openBookmark(item, {disposition:disposition === 'currentTab' ? omnibox : disposition});
  } catch {
    console.warn(t('quickOpenFailed'));
  } finally {
    omniboxItems = null;
  }
});
