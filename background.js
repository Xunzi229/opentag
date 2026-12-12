chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
importScripts('core.js', 'store.js', 'ai.js', 'auto-tag.js');

chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL('index.html');
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const existing = tabs.find(tab => tab.url === url);
  if (existing) await chrome.tabs.update(existing.id, { active: true });
  else await chrome.tabs.create({ url });
});

let opening = false;

async function openQuickSearch(tab) {
  if (opening || !tab?.active) return;
  opening = true;
  try {
    const tabId = tab.id;
    const windowId = tab.windowId;
    if (chrome.action.openPopup) {
      try {
        await chrome.action.setPopup({ tabId, popup: 'quick.html' });
        await chrome.action.openPopup({ windowId });
        return;
      } catch {
        if (!(await chrome.tabs.get(tabId)).active) return;
      } finally {
        await chrome.action.setPopup({ tabId, popup: '' }).catch(() => {});
      }
    }
    const parent = await chrome.windows.get(windowId);
    const width = Math.min(590, parent.width);
    const height = Math.min(570, parent.height);
    await chrome.windows.create({
      url: chrome.runtime.getURL(`quick.html?source=${windowId}`), type: 'popup', focused: true,
      width, height, left: parent.left + Math.round((parent.width - width) / 2),
      top: parent.top + Math.round((parent.height - height) / 3)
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
  if (message?.type !== 'open-bookmark' || sender.id !== chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL(''))) return;
  openBookmark(message).then(respond, () => respond(false));
  return true;
});
