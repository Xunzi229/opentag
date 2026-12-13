chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
importScripts('core.js', 'store.js', 'ai.js', 'auto-tag.js', 'quick-overlay.js');

chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL('index.html');
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const existing = tabs.find(tab => tab.url === url);
  if (existing) await chrome.tabs.update(existing.id, { active: true });
  else await chrome.tabs.create({ url });
});

let opening = false;
let pendingOverlay;

async function showInTab(tab) {
  if (tab.url?.startsWith(chrome.runtime.getURL('index.html'))) {
    return chrome.runtime.sendMessage({type:'show-quick', tabId:tab.id});
  }
  if (tab.url && !/^https?:/.test(tab.url)) return false;
  pendingOverlay = {tabId:tab.id, token:crypto.randomUUID()};
  try {
    const [injection] = await chrome.scripting.executeScript({
      target: {tabId:tab.id}, func: mountQuickOverlay,
      args: [chrome.runtime.getURL('quick.html'), pendingOverlay.token]
    });
    return injection?.result;
  } finally {
    pendingOverlay = null;
  }
}

async function openQuickSearch(tab) {
  if (opening || !tab?.active || tab.url?.startsWith(chrome.runtime.getURL('quick.html'))) return;
  opening = true;
  try {
    if (await showInTab(tab).catch(() => false)) return;
    const current = await chrome.tabs.get(tab.id).catch(() => null);
    if (!current?.active) return;
    const windowId = current.windowId;
    const parent = await chrome.windows.get(windowId);
    const width = Math.min(820, parent.width);
    const height = Math.min(570, parent.height);
    await chrome.windows.create({
      url: chrome.runtime.getURL(`quick.html?source=${windowId}`), type: 'popup', focused: true,
      width, height, left: parent.left + Math.round((parent.width - width) / 2),
      top: parent.top + Math.round((parent.height - height) / 2)
    });
  } finally {
    opening = false;
  }
}

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'quick-search') return;
  const active = tab?.active ? tab : (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0];
  await openQuickSearch(active);
});

async function openBookmark({id, url, windowId}) {
  const [node] = await chrome.bookmarks.get(id);
  if (node?.url !== url || !Core.safeUrl(url)) return false;
  const target = { url, active:true };
  if (Number.isInteger(windowId)) target.windowId = windowId;
  await chrome.tabs.create(target);
  await Store.recordOpen(id).catch(() => console.warn('未能保存书签打开记录'));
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
  if (message?.type !== 'open-bookmark') return;
  openBookmark({...message, windowId:message.windowId ?? sender.tab?.windowId}).then(respond, () => respond(false));
  return true;
});
