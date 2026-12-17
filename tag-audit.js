(() => {
  const aliases = new Map([
    ['前端', 'frontend'], ['fe', 'frontend'], ['后端', 'backend'],
    ['人工智能', 'ai'], ['artificialintelligence', 'ai'], ['机器学习', 'machinelearning'],
    ['开源', 'opensource'], ['设计', 'design'], ['开发', 'development'], ['工具', 'tools'],
    ['用户界面', 'ui'], ['用户体验', 'ux'], ['javascript', 'js'], ['typescript', 'ts']
  ]);

  function localMerges(counts) {
    const known = new Map(), shorter = new Map();
    const merges = [];
    // 只索引保留的高频标签，避免出现 A → B → C 的连锁合并。
    for (const [from] of counts) {
      const key = Core.nameKey(from).replace(/[\s_-]/g, '');
      if (!key) continue;
      const signatures = [key];
      if (aliases.has(key)) signatures.push(aliases.get(key));
      if (/\p{Script=Han}/u.test(key)) signatures.push(pinyinPro.pinyin(key, {toneType:'none', separator:'', v:true}));
      const cuts = [];
      if (/^[a-z]{5,40}$/.test(key)) {
        for (let i = 0; i < key.length; i++) {
          const left = key.slice(0,i), right = key.slice(i + 1);
          signatures.push(left + '\0' + right);
          cuts.push(left + right);
        }
      }
      const to = signatures.map(s => known.get(s)).find(Boolean) || shorter.get(key) || cuts.map(s => known.get(s)).find(Boolean);
      if (to) merges.push({from, to});
      else {
        for (const s of signatures) known.set(s, from);
        for (const cut of cuts) if (!shorter.has(cut)) shorter.set(cut, from);
      }
    }
    return merges;
  }

  async function applyMerges(items, changes) {
    const related = new Set([...changes.keys(), ...changes.values()]);
    const involved = item => item.tags.some(tag => related.has(tag));
    const before = new Map(items.filter(involved).map(item => [item.id, item]));
    const replace = tags => [...new Set(tags.map(tag => changes.get(tag) || tag))];
    const count = await Store.change(async data => {
      const current = (await Store.load(data)).items.filter(involved);
      if (current.length !== before.size || current.some(item => {
        const old = before.get(item.id);
        return old?.url !== item.url || old.title !== item.title || JSON.stringify(old.tags) !== JSON.stringify(item.tags);
      })) throw new Error(t('auditChanged'));
      const affected = current.filter(item => item.tags.some(tag => changes.has(tag)));
      for (const item of affected) Store.patch(data,item.id,{tags:replace(item.tags)});
      return affected.length;
    });
    state.filters = replace(state.filters);
    await done(t('auditDone', {pairs:changes.size, count}));
  }

  function previewMerges(items, counts, merges, remote) {
    const usage = new Map(counts);
    const singles = counts.filter(([,count]) => count === 1);
    const next = remote ? action('auditTags', t('auditLocal'), 'tags') : config.remote
      ? action('auditTags', t('auditAI'), 'sparkles', 'btn secondary', 'ai')
      : action('settings', t('auditSetup'), 'settings');
    const form = show(t('auditTags'), `
      <div class="inline"><strong class="grow">${esc(t(remote ? 'auditAI' : 'auditLocal'))}</strong>${next}</div>
      ${remote ? '' : `<p class="muted">${esc(t('auditAiHint'))}</p>`}
      <strong>${esc(t('auditSummary',{count:counts.length, pairs:merges.length}))}</strong>
      <p class="hint">${esc(t(merges.length ? 'auditGuide' : 'auditNoPairs'))}</p>
      <div>${merges.map(({from,to},i) => `<div class="row">
        <label class="grow"><input type="checkbox" name="merge" value="${i}">
          <span class="muted">${esc(from)} (${usage.get(from)})</span> →
          <strong class="muted">${esc(to)} (${usage.get(to)})</strong></label></div>`).join('')}</div>
      ${singles.length ? `<details><summary>${esc(t('auditSingles',{count:singles.length}))}</summary><div class="wrap"></div></details>` : ''}`, {
      wide:true, label:t('auditApply'), extra:'<span id="audit-impact" class="muted grow" role="status"></span>',
      submit: merges.length ? () => applyMerges(items, selectedMerges()) : undefined
    });
    const details = form.querySelector('details');
    if (details) details.ontoggle = () => {
      if (!details.open) return;
      details.querySelector('.wrap').innerHTML = singles.map(([tag]) =>
        `<button type="button" class="choice" data-action="locate" data-value="${esc(tag)}"><span class="truncate">${esc(tag)}</span></button>`).join('');
    };
    if (!merges.length) return;
    function selectedMerges() {
      return new Map(new FormData(form).getAll('merge').map(i => [merges[i].from, merges[i].to]));
    }
    form.onchange = () => {
      const selected = selectedMerges();
      const count = items.filter(item => item.tags.some(tag => selected.has(tag))).length;
      $('#audit-impact').textContent = t('auditSelection',{pairs:selected.size, count});
      form.querySelector('[type=submit]').disabled = !selected.size;
    };
    form.onchange();
  }

  actions.auditTags = async value => {
    const {items} = library;
    const counts = Core.labelCounts(items);
    if (value !== 'ai') return previewMerges(items, counts, localMerges(counts), false);
    // 短标题可能被本地规则直接用作标签。
    const excluded = new Set(items.flatMap(item => [item.host, Core.nameKey(item.title)]));
    const labels = counts.filter(([tag]) => {
      const key = Core.nameKey(tag);
      return Core.validName(tag) && !excluded.has(key) && !/[@.:。\\]|^\/|\/\//.test(key);
    });
    if (labels.length < 2) throw new Error(t('auditTooFew'));
    const settings = config;
    if (!await confirmAI(settings,'audit',controller.signal,labels.length)) return;
    show(t('auditAI'), `<p>${esc(t('auditRunning'))}</p><progress></progress>`, {
      extra:action('auditTags',t('auditLocal'),'tags'), cancel:t('cancelTask')
    });
    const signal = controller.signal;
    try {
      const merges = await AI.auditTags(settings,labels,signal);
      if (!signal.aborted) previewMerges(items, labels, merges, true);
    } catch (error) {
      if (signal.aborted) return;
      previewMerges(items, counts, localMerges(counts), false);
      report(error);
    }
  };
})();
