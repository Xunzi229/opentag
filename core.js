const Core = (() => {
  const categories = ['开发技术', '设计灵感', '人工智能', '效率工具', '学习资源', '生活娱乐'];
  const rules = [
    [2, /chatgpt|openai|deepseek|claude|gemini|huggingface|midjourney|人工智能|大模型|机器学习|\bai\b/i, 'AI', 'AI'],
    [1, /dribbble|figma|behance|awwwards|设计|配色|图标|插画|unsplash|pinterest|design|\bui\b/i, '设计', 'Design'],
    [4, /coursera|udemy|学习|教程|课程|大学|wikipedia|arxiv|教育/i, '学习', 'Learning'],
    [0, /github|gitlab|开发|编程|代码|技术|前端|python|react|vue|javascript|stack\s?overflow|developer|vercel|tailwind|localhost/i, '开发', 'Development'],
    [3, /notion|slack|linear|效率|工具|在线转换|飞书|文档|trello|obsidian|office|docs/i, '工具', 'Tools'],
    [5, /youtube|bilibili|spotify|netflix|旅行|音乐|美食|视频|电影|购物|douban/i, '生活', 'Lifestyle']
  ];

  function host(url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
  }

  function safeUrl(url) {
    try { return ['http:', 'https:'].includes(new URL(url).protocol); } catch { return false; }
  }

  function tags(value) {
    const items = Array.isArray(value) ? value : value.split(/[,，、;；\n]/);
    return [...new Set(items.filter(item => typeof item === 'string').map(item => item.trim().replace(/^#+/, '').trim()).filter(Boolean))];
  }

  function nameKey(name) {
    return name.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
  }

  function validName(name) {
    return !!name && name.length <= 40 && !/[,，、;；\u0000-\u001f]|^#/.test(name);
  }

  function mergeTags(existing, suggestions) {
    const merged = [...existing];
    const seen = new Set(existing.map(nameKey));
    for (const tag of suggestions) {
      const key = nameKey(tag);
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(tag);
    }
    return merged;
  }

  function labelCounts(items) {
    const counts = new Map();
    for (const item of items) for (const tag of item.tags) counts.set(tag, (counts.get(tag) || 0) + 1);
    return [...counts].sort((left, right) => right[1] - left[1]);
  }

  function tagSpelling(items) {
    const spelling = new Map();
    function preferredTag(tag) {
      const key = nameKey(tag);
      if (!spelling.has(key)) spelling.set(key,tag);
      return spelling.get(key);
    }
    for (const [tag] of labelCounts(items)) preferredTag(tag);
    return preferredTag;
  }

  function canonical(url) {
    if (!safeUrl(url)) return url;
    const target = new URL(url);
    for (const key of [...target.searchParams.keys()]) {
      if (/^(utm_.*|fbclid|gclid)$/i.test(key)) target.searchParams.delete(key);
    }
    return target.href;
  }

  function duplicates(items) {
    const groups = new Map();
    for (const item of items) {
      const key = canonical(item.url);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    }
    return [...groups.values()].filter(group => group.length > 1);
  }

  const readings = new Map();

  function reading(text) {
    if (readings.has(text)) return readings.get(text);
    const parts = pinyinPro.pinyin(text, { type:'array', toneType:'none', v:true });
    const starts = [];
    let full = '', initials = '';
    for (const part of parts) {
      starts.push(full.length);
      full += part;
      initials += part.charAt(0);
    }
    const result = { full, initials, starts };
    if (readings.size >= 10000) readings.delete(readings.keys().next().value);
    readings.set(text, result);
    return result;
  }

  function textMatcher(query, exact = false) {
    const term = query.trim().toLowerCase();
    const spelling = term.replaceAll('ü', 'v');
    const phonetic = (exact || term.length >= 2) && /[a-z]/.test(spelling) && typeof pinyinPro !== 'undefined';
    return (value = '') => {
      const text = value.toLowerCase();
      if (exact ? text === term : text.includes(term)) return true;
      if (!phonetic || !/\p{Script=Han}/u.test(text)) return false;
      const { full, initials, starts } = reading(text);
      if (exact) return full === spelling || initials === spelling;
      return initials.includes(spelling) || (full.includes(spelling) && starts.some(offset => full.startsWith(spelling, offset)));
    };
  }

  function folderMatcher(query) {
    const matches = query.trim().replace(/\s*[\\/]\s*/g, '/').split(/\s+/).map(term => textMatcher(term));
    return path => {
      const normalized = path.replace(/\s*\/\s*/g, '/');
      return matches.every(match => match(normalized));
    };
  }

  function searchTerms(query) {
    return query.toLowerCase().trim().split(/\s+/).filter(Boolean).map(term => {
      const tagOnly = term.startsWith('#');
      return { term, tagOnly, match: textMatcher(tagOnly ? term.slice(1) : term, tagOnly) };
    });
  }

  function previewTags(labels, query, limit) {
    if (!query || labels.length <= limit) return labels.slice(0, limit);
    const terms = searchTerms(query);
    const matched = [], others = [];
    for (const label of labels) {
      if (terms.some(({match}) => match(label))) matched.push(label);
      else others.push(label);
    }
    return matched.concat(others).slice(0, limit);
  }

  function usageScore(item, now) {
    if (!item.lastOpened) return 0;
    const days = Math.max(0, now - item.lastOpened) / 86400000;
    const frequency = Math.log2(Math.max(1, item.openCount || 0));
    return (1 + 0.35 * frequency) / (1 + days / 3);
  }

  function inSelectedTree(ids, rules) {
    const nearest = ids.findLast(id => rules.has(id));
    return rules.get(nearest) === true;
  }

  function search(items, {query, filters, sort, folderRules, includeChildren}) {
    const terms = searchTerms(query);
    const found = items.filter(item => {
      if (folderRules?.size && !(includeChildren ? inSelectedTree(item.folderIds, folderRules) : folderRules.get(item.parentId))) return false;
      if (!filters.every(tag => item.tags.includes(tag))) return false;
      return terms.every(({term, tagOnly, match}) => item.tags.some(match) || (!tagOnly && (
        match(item.title) || match(item.category) || item.url.toLowerCase().includes(term) ||
        match(item.folder.replaceAll(' / ', '/')) || match(item.note)
      )));
    });
    if (sort === 'quick') {
      const needle = query.trim().toLowerCase();
      const exact = textMatcher(needle, true);
      const score = item => {
        if (!needle) return 0;
        const title = item.title.toLowerCase();
        if (title === needle || item.host === needle) return 4;
        if (title.startsWith(needle) || item.host.startsWith(needle)) return 3;
        if (item.tags.some(exact) || exact(item.category) || exact(title)) return 2;
        return title.includes(needle) || item.host.includes(needle) ? 1 : 0;
      };
      const now = Date.now();
      const scores = new Map(found.map(item => [item, { match: score(item), usage: usageScore(item, now) }]));
      return found.sort((left,right) => {
        const first = scores.get(left), second = scores.get(right);
        return second.match - first.match || second.usage - first.usage ||
          Number(right.star) - Number(left.star) || right.dateAdded - left.dateAdded;
      });
    }
    const sorts = {
      browser: (left, right) => left.order - right.order,
      newest: (left, right) => right.dateAdded - left.dateAdded,
      oldest: (left, right) => left.dateAdded - right.dateAdded,
      title: (left, right) => left.title.localeCompare(right.title, typeof I18n !== 'undefined' ? I18n.locale() : 'zh-CN'),
      site: (left, right) => left.host.localeCompare(right.host)
    };
    return found.sort(sorts[sort]);
  }

  function localSuggestion(item, names) {
    const text = `${item.title} ${item.host}`;
    const folder = item.folder || '';
    const match = rules.find(([, pattern]) => pattern.test(text)) || rules.find(([, pattern]) => pattern.test(folder));
    const category = names.find(name => text.includes(name)) || (match && names.includes(categories[match[0]]) ? categories[match[0]] : names.find(name => folder.includes(name)) || '');
    const parts = item.title.split(/\s+[-–—·]\s+|[|｜:：/·,，、;；()（）【】]/).map(part => part.trim());
    const specific = [];
    for (const part of parts) {
      if (!part || /^(首页|主页|登录|注册|官网|官方网站|未命名|home|login|index|https?|www\..*|[\d.]+)$/i.test(part)) continue;
      if (part.length <= 24 && !/[\u4e00-\u9fff]/.test(part) && validName(part)) {
        specific.push(part);
        continue;
      }
      const terms = part.match(/[a-z][a-z0-9]*(?:[.+-][a-z0-9]+)*\+*#?|前端|后端|设计系统|配色|图标|视频|音乐|教程|翻译|文档|笔记|协作|编程|绘画|开源|自动化测试|端到端测试|接口测试|工作流/gi) || [];
      if (part.length <= 12 && validName(part) && !/[a-z]/i.test(part)) specific.push(part);
      else specific.push(...terms.filter(word => word.length > 1 && word.length <= 24 && !/^(the|for|and|with|of|to|by|on|www|https?|com|html)$/i.test(word)));
    }
    const site = item.host.split('.')[0];
    const includeSite = !specific.length || (!/^(www|app|developer|docs|login|console|portal)$/i.test(site) && !specific.some(term => nameKey(term).replace(/\s/g,'') === site));
    const ruleTag = match ? (typeof I18n !== 'undefined' && I18n.isEn() ? match[3] : match[2]) : '';
    const labels = mergeTags([], [...specific, ...tags([ruleTag, includeSite && site])]);
    return {category, tags: labels};
  }

  return { categories, host, safeUrl, tags, nameKey, validName, mergeTags, labelCounts, tagSpelling, duplicates, textMatcher, folderMatcher, inSelectedTree, previewTags, search, localSuggestion };
})();
