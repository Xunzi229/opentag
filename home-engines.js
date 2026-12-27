const HomeEngines = (() => {
  const {options} = HomeSettings;
  const builtins = {
    google: {name:'Google', web:'https://www.google.com/search?q=%s', images:'https://www.google.com/search?udm=2&q=%s', videos:'https://www.google.com/search?udm=7&q=%s'},
    bing: {name:'Bing', web:'https://www.bing.com/search?q=%s', images:'https://www.bing.com/images/search?q=%s', videos:'https://www.bing.com/videos/search?q=%s'},
    baidu: {name:'百度', web:'https://www.baidu.com/s?wd=%s', images:'https://image.baidu.com/search/index?tn=baiduimage&word=%s', videos:'https://www.baidu.com/sf/vsearch?pd=video&wd=%s'},
    duck: {name:'DuckDuckGo', web:'https://duckduckgo.com/?q=%s', images:'https://duckduckgo.com/?iax=images&ia=images&q=%s', videos:'https://duckduckgo.com/?iax=videos&ia=videos&q=%s'}
  };
  const manager = document.querySelector('#engine-manager');
  const list = document.querySelector('#engine-list');
  const editor = document.querySelector('#engine-editor');
  const form = editor.querySelector('form');
  const remove = document.querySelector('#remove-engine');
  const error = form.querySelector('[role=alert]');
  const defaults = () => Object.keys(builtins).map(id => ({id}));
  const entries = () => options.engines || defaults();
  const info = item => builtins[item.id] || item;

  function sync() {
    const enabled = entries().filter(item => !item.hidden);
    const current = info(enabled.find(item => item.id === options.engine));
    if (options.mode !== 'bookmarks' && !current[options.mode]) {
      options.mode = 'web';
      HomeSettings.save();
    }
    document.querySelector('#search-prefs [name=engine]').innerHTML = enabled.map(item =>
      option(item.id,info(item).name,options.engine)).join('');
    document.querySelector('#engine-choices').innerHTML = enabled.map(item => {
      const selected = item.id === options.engine;
      const provider = info(item);
      return `<button data-provider="${item.id}" aria-pressed="${selected}" title="${esc(provider.name)}">
        ${logo(item.id,provider)}<span class="engine-name">${esc(provider.name)}</span>${selected ? icon('check',17) : ''}
      </button>`;
    }).join('');
    const button = document.querySelector('#engine');
    button.title = current.name + ' · ' + t('homeEngine');
    button.setAttribute('aria-label',button.title);
    button.innerHTML = logo(options.engine,current) + icon('chevron-down',14);
    if (manager.open) render();
    return current;
  }

  function reset() {
    const custom = entries().filter(item => !builtins[item.id]);
    for (const item of custom) item.hidden = false;
    return custom.length ? defaults().concat(custom) : null;
  }

  function logo(id,provider) {
    const letter = {google:'G',bing:'b',baidu:'du',duck:'D'}[id];
    if (letter) return `<span class="provider ${id}" aria-hidden="true">${letter}</span>`;
    return siteIcon({url:new URL(provider.web).origin});
  }

  function render() {
    const rows = entries();
    const onlyOne = rows.filter(item => !item.hidden).length === 1;
    list.innerHTML = rows.map((item,index) => {
      const {id,hidden} = item;
      const provider = info(item);
      const selected = id === options.engine;
      const action = (key,title,symbol,disabled = false) =>
        `<button data-action="${key}" title="${t(title)}" aria-label="${esc(t(title) + ' ' + provider.name)}" ${disabled ? 'disabled' : ''}>${icon(symbol,16)}</button>`;
      const locked = onlyOne && !hidden;
      return `<div data-engine="${id}">
        <button data-action="select" aria-pressed="${selected}" title="${t('engineSelect')}">
          ${logo(id,provider)}
          <span class="engine-info"><span>${esc(provider.name)}</span><small>${esc(Core.host(provider.web))}</small></span>
          <span class="engine-default">${t(selected ? 'engineDefault' : 'engineSetDefault')}</span>
        </button>
        ${builtins[id] ? '' : action('edit','editEngine','pencil')}
        ${action('up','engineUp','chevron-down',index === 0)}
        ${action('down','engineDown','chevron-down',index === rows.length - 1)}
        <label class="toggle" title="${t(locked ? 'engineKeepOne' : 'engineShow')}"><input role="switch" type="checkbox" aria-label="${esc(t('engineShow') + ' ' + provider.name)}" ${hidden ? '' : 'checked'} ${locked ? 'disabled' : ''}></label>
      </div>`;
    }).join('');
  }

  function open() {
    render();
    manager.showModal();
    list.querySelector('[aria-pressed=true]').focus();
  }

  function edit(item) {
    form.reset();
    form.dataset.id = item?.id || '';
    document.querySelector('#edit-engine-title').textContent = t(item ? 'editEngine' : 'addEngine');
    document.querySelector('#delete-engine').hidden = !item;
    if (item) {
      for (const field of form.querySelectorAll('input')) field.value = item[field.name];
    }
    form.querySelector('details').open = !!(item?.images || item?.videos);
    error.textContent = '';
    editor.showModal();
  }

  function validate(engine) {
    if (!engine.name) return ['name','engineNameRequired'];
    if (entries().some(item => item.id !== engine.id && Core.nameKey(info(item).name) === Core.nameKey(engine.name))) {
      return ['name','engineDuplicate'];
    }
    for (const key of ['web','images','videos']) {
      const url = engine[key];
      if (!url && key !== 'web') continue;
      if (!Core.safeUrl(url)) return [key,'engineInvalidUrl'];
      // 搜索词只能放在路径、参数或片段中，不能改变目标主机。
      const slot = url.search(/%s|\{query\}/);
      if (slot < 0 || !/^https?:\/\/[^/?#\\\s]+[/?#]/i.test(url.slice(0,slot))) {
        return [key,'engineMissingQuery'];
      }
    }
  }

  function init(changed) {
    function save(rows) {
      if (!rows.some(item => item.id === options.engine && !item.hidden)) {
        const next = rows.find(item => !item.hidden) || rows[0];
        next.hidden = false;
        options.engine = next.id;
      }
      options.engines = rows;
      HomeSettings.save();
      changed();
    }

    document.querySelector('#engines-done').onclick = () => manager.close();
    document.querySelector('#add-engine').onclick = () => edit();
    document.querySelector('#cancel-engine').onclick = () => editor.close();
    list.onclick = event => {
      const button = event.target.closest('button');
      if (!button) return;
      const {action} = button.dataset;
      const rows = entries();
      const index = rows.findIndex(item => item.id === button.closest('[data-engine]').dataset.engine);
      const item = rows[index];
      if (action === 'edit') return edit(item);
      if (action === 'select') {
        item.hidden = false;
        options.engine = item.id;
      } else {
        rows.splice(index,1);
        rows.splice(index + (action === 'up' ? -1 : 1),0,item);
      }
      save(rows);
      const row = list.querySelector(`[data-engine="${item.id}"]`);
      (row.querySelector(`[data-action=${action}]:enabled`) || row.firstElementChild).focus();
    };
    list.onchange = event => {
      const rows = entries();
      const id = event.target.closest('[data-engine]').dataset.engine;
      rows.find(item => item.id === id).hidden = !event.target.checked;
      save(rows);
      list.querySelector(`[data-engine="${id}"] input`).focus();
    };
    form.onclick = event => {
      if (!event.target.matches('.template-field button')) return;
      const field = event.target.previousElementSibling;
      field.setRangeText('%s',field.selectionStart,field.selectionEnd,'end');
      field.focus();
      error.textContent = '';
    };
    form.oninput = () => { error.textContent = ''; };
    form.onsubmit = event => {
      event.preventDefault();
      const engine = {id:form.dataset.id || crypto.randomUUID()};
      for (const [key,value] of new FormData(form)) engine[key] = value.trim();
      const invalid = validate(engine);
      if (invalid) {
        const [field,message] = invalid;
        error.textContent = t(message);
        if (field === 'images' || field === 'videos') form.querySelector('details').open = true;
        form.elements[field].focus();
        return;
      }
      const rows = entries();
      if (form.dataset.id) Object.assign(rows.find(item => item.id === engine.id),engine);
      else {
        rows.push(engine);
        options.engine = engine.id;
      }
      editor.close();
      save(rows);
      list.querySelector(`[data-engine="${engine.id}"] [data-action=select]`).focus();
    };
    document.querySelector('#delete-engine').onclick = () => {
      const item = entries().find(item => item.id === form.dataset.id);
      document.querySelector('#remove-engine-title').textContent = t('engineDeleteTitle',{name:item.name});
      remove.showModal();
    };
    remove.querySelector('form').onsubmit = event => {
      if (event.submitter.value !== 'delete') return;
      editor.close();
      save(entries().filter(item => item.id !== form.dataset.id));
    };
  }

  return {init,open,sync,reset};
})();
