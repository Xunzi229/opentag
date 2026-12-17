(() => {
  const queueKey = 'opentag-auto-queue';
  const checkpointKey = 'opentag-auto-checkpoint';
  let importing;
  let running = false;
  let timer;

  function engine(settings) {
    if (settings?.autoTag === 'off') return '';
    if (settings?.autoTag === 'remote' || (!settings?.autoTag && settings?.remote)) {
      if (!settings.remote || !settings.autoApproved || settings.keyUnavailable) return '';
      return settings.autoApproved;
    }
    return 'local';
  }

  function delay(jobs) {
    return Math.min(jobs[0].added + 5000, jobs.at(-1).added + 3000) - Date.now();
  }

  async function saveQueue(jobs, checkpoint) {
    clearTimeout(timer);
    const updates = checkpoint ? { [checkpointKey]: checkpoint } : {};
    if (jobs.length) {
      if (!await chrome.alarms.get(queueKey)) {
        await chrome.alarms.create(queueKey, { periodInMinutes: 1 });
      }
      await chrome.storage.local.set({ ...updates, [queueKey]: jobs });
      timer = setTimeout(run, Math.max(0, delay(jobs)));
    } else {
      if (checkpoint) await chrome.storage.local.set(updates);
      await chrome.storage.local.remove(queueKey);
      await chrome.alarms.clear(queueKey);
    }
  }

  function collect(node, createdIds) {
    return navigator.locks.request(queueKey, async () => {
      const scan = !node;
      const previous = (await chrome.storage.local.get(checkpointKey))[checkpointKey];
      const settings = await Store.settings();
      const mode = engine(settings);
      const sameMode = previous?.mode === mode;
      const since = settings?.autoApprovedAt || (sameMode ? previous.since : Date.now());
      const canRecover = previous && (sameMode || settings?.autoApprovedAt);
      const seen = scan ? {} : previous?.seen || {};
      const jobs = (await chrome.storage.local.get(queueKey))[queueKey] || [];
      const queued = new Map(jobs.map(job => [job.id, job.dateAdded]));
      const items = scan ? (await Store.snapshot()).items : [node];
      const added = Date.now();
      for (const item of items) {
        const {id, dateAdded} = item;
        const known = previous?.seen[id] === dateAdded;
        seen[id] = dateAdded;
        if (!mode || known || queued.get(id) === dateAdded) continue;
        if (scan && !canRecover && !createdIds?.has(id)) continue;
        if (scan && !eligible(item)) continue;
        if (mode !== 'local' && (scan || dateAdded) && dateAdded < since) continue;
        jobs.push({ id, dateAdded, added, engine: mode });
      }
      const checkpoint = scan || previous ? { mode, since, seen } : null;
      await saveQueue(jobs, checkpoint);
    });
  }

  function takeBatch() {
    return navigator.locks.request(queueKey, async () => {
      const jobs = (await chrome.storage.local.get(queueKey))[queueKey] || [];
      const limit = jobs.some(entry => entry.engine !== 'local') ? 8 : 100;
      const batch = jobs.length && delay(jobs) <= 0 ? jobs.splice(0, limit) : [];
      await saveQueue(jobs);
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
    const localIndex = remote ? null : Core.learningIndex(library.items);
    const answers = remote
      ? await AI.suggest(settings, items, library.categories, AbortSignal.timeout(25000))
      : items.map(item => Core.localSuggestion(item, library.categories, localIndex));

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
        if (!remote) values.autoTagged = true;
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
      while (!importing) {
        const batch = await takeBatch();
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

  chrome.bookmarks.onImportBegan.addListener(() => { importing = new Set(); });
  chrome.bookmarks.onImportEnded.addListener(() => {
    const created = importing;
    importing = null;
    return collect(null, created);
  });
  chrome.bookmarks.onCreated.addListener((id, node) => {
    if (node.unmodifiable || !Core.safeUrl(node.url)) return;
    if (importing) importing.add(id);
    else return collect({ id, dateAdded: node.dateAdded || 0 });
  });
  chrome.alarms.onAlarm.addListener(alarm => { if (alarm.name === queueKey) run(); });
  function reconcile() {
    if (!importing) return collect();
  }
  chrome.runtime.onStartup.addListener(reconcile);
  chrome.runtime.onInstalled.addListener(reconcile);
})();
