(() => {
  const queueKey = 'opentag-auto-queue';
  let importing = false;
  let running = false;
  let timer;

  function engine(settings) {
    if (settings?.autoTag === 'off') return '';
    if (settings?.autoTag === 'remote') {
      if (!settings.remote || !settings.autoApproved || settings.keyUnavailable) return '';
      return settings.autoApproved;
    }
    return 'local';
  }

  function delay(jobs) {
    return Math.min(jobs[0].added + 5000, jobs.at(-1).added + 3000) - Date.now();
  }

  function queue(job) {
    return navigator.locks.request(queueKey, async () => {
      const jobs = (await chrome.storage.local.get(queueKey))[queueKey] || [];
      if (job) jobs.push(job);
      let batch = [];
      if (!job && jobs.length && delay(jobs) <= 0) {
        const limit = jobs.some(entry => entry.engine !== 'local') ? 8 : 100;
        batch = jobs.splice(0, limit);
      }
      clearTimeout(timer);
      if (jobs.length) {
        if ((!job || jobs.length === 1) && !await chrome.alarms.get(queueKey)) {
          await chrome.alarms.create(queueKey, { periodInMinutes: 1 });
        }
        await chrome.storage.local.set({ [queueKey]: jobs });
        timer = setTimeout(run, Math.max(0, delay(jobs)));
      } else {
        await chrome.storage.local.remove(queueKey);
        await chrome.alarms.clear(queueKey);
      }
      return batch;
    });
  }

  function eligible(item) {
    return !item.readOnly && !item.restored && !item.tags.length && Core.safeUrl(item.url);
  }

  async function processBatch(batch) {
    const library = await Store.snapshot();
    const settings = await Store.settings();
    const mode = engine(settings);
    if (!mode) return;
    const pending = new Map(batch.filter(job => job.engine === mode).map(job => [job.id,job.dateAdded]));
    const items = library.items.filter(item => pending.get(item.id) === item.dateAdded && eligible(item));
    if (!items.length) return;
    const remote = mode !== 'local';
    if (remote && !await chrome.permissions.contains(AI.permission(settings))) {
      throw new Error(t('autoNeedPermission'));
    }
    const answers = remote
      ? await AI.suggest(settings, items, library.categories, AbortSignal.timeout(25000))
      : items.map(item => Core.localSuggestion(item, library.categories));

    const count = await Store.change(async data => {
      const latest = await Store.load(data);
      const current = await Store.settings();
      if (engine(current) !== mode || (remote && JSON.stringify(settings) !== JSON.stringify(current))) return 0;
      const byId = new Map(latest.items.map(item => [item.id,item]));
      const preferred = Core.tagSpelling(latest.items);
      const categories = new Map(data.categories.map(name => [Core.nameKey(name),name]));
      let applied = 0;
      items.forEach((item, index) => {
        const now = byId.get(item.id);
        const answer = answers[index];
        if (!now || !eligible(now) || !answer.tags.length || now.dateAdded !== item.dateAdded ||
            now.title !== item.title || now.url !== item.url || now.parentId !== item.parentId || now.folder !== item.folder) return;
        const values = { tags: Core.mergeTags([], answer.tags.map(preferred)) };
        if (!now.category && !item.category && answer.category) {
          const key = Core.nameKey(answer.category);
          if (!categories.has(key) && remote && settings.allowNewCategories !== false && !library.categories.includes(answer.category)) {
            data.categories.push(answer.category);
            categories.set(key, answer.category);
          }
          if (categories.has(key)) values.category = categories.get(key);
        }
        if (!now.note && !item.note && answer.note) values.note = answer.note;
        Store.patch(data, item.id, values);
        applied++;
      });
      return applied;
    });
    return t('autoTagDone', { engine: remote ? t('engineAiShort') : t('engineLocalShort'), count, total: items.length });
  }

  async function run() {
    if (running) return;
    running = true;
    try {
      while (true) {
        const batch = await queue();
        if (!batch.length) return;
        let message;
        try {
          message = await processBatch(batch);
        } catch (error) {
          const reason = error.name === 'TimeoutError' ? t('autoTagTimeout') : error.message;
          message = t('autoTagFailed', { reason });
        }
        if (message) await chrome.storage.local.set({ lastAutoTag: { time: Date.now(), message } });
      }
    } finally {
      running = false;
    }
  }

  chrome.bookmarks.onImportBegan.addListener(() => { importing = true; });
  chrome.bookmarks.onImportEnded.addListener(() => { importing = false; });
  chrome.bookmarks.onCreated.addListener(async (id, node) => {
    if (importing || node.unmodifiable || !Core.safeUrl(node.url)) return;
    const mode = engine(await Store.settings());
    if (mode) await queue({ id, dateAdded: node.dateAdded || 0, added: Date.now(), engine: mode });
  });
  chrome.alarms.onAlarm.addListener(alarm => { if (alarm.name === queueKey) run(); });
  chrome.runtime.onStartup.addListener(run);
  chrome.runtime.onInstalled.addListener(run);
})();
