const HomeSettings = (() => {
  const defaults = {
    wall:'forest', shade:28, blur:0, shuffleOnLoad:false, shuffle:true,
    fontShadow:true, fontSize:14, fontColor:'#ffffff',
    clock:false, date:false, seconds:false, hour12:false, clockSize:100,
    links:true, stars:false, pinnedSites:[], hiddenSites:[], siteOrder:[], layout:'2x6', rows:3, columns:6, pageLimit:3, spacing:32, showAdd:true,
    showNames:true, hdIcons:true, glassIcons:false, iconShadow:true, animation:false, iconRadius:50, iconOpacity:100, iconSize:60,
    engine:'google', engines:null, mode:'web', search:true, showModes:true, showSubmit:true, remember:false,
    focus:true, localMatches:true, searchSize:86, searchRadius:50, searchOpacity:100,
    scale:100, panelScale:100, topSites:false, topBookmarks:false, topHistory:true, topAI:true, arrows:false,
    siteNewTab:false, searchNewTab:true, bookmarkNewTab:false, historyNewTab:false
  };
  const options = {...defaults, ...JSON.parse(localStorage.getItem('home'))};
  const walls = {
    forest:['homeForest','assets/forest.webp'],
    sky:['homeSky','assets/sky.png'],
    dusk:['homeDusk','assets/dusk.svg']
  };
  const presets = ['2x4','2x5','2x6','2x7','3x3'];
  const colors = ['#ffffff','#283345','#f86a60','#ffab45','#ffe066','#79d996','#56d9df','#669cff','#b69bff'];
  const panel = document.querySelector('#preferences');
  const sections = document.querySelector('#pref-sections');
  const tabs = document.querySelector('#pref-tabs');

  function save() {
    localStorage.setItem('home', JSON.stringify(options));
  }

  function saveSites() {
    // 其他首页可能已调整布局，本页只更新网站偏好。
    const saved = JSON.parse(localStorage.getItem('home'));
    const {pinnedSites,hiddenSites,siteOrder} = options;
    localStorage.setItem('home',JSON.stringify({...saved,pinnedSites,hiddenSites,siteOrder}));
  }

  function shuffle() {
    const choices = Object.keys(walls).filter(key => key !== options.wall);
    options.wall = choices[Math.floor(Math.random() * choices.length)];
    save();
    applyWall();
  }

  function applyWall() {
    const [name,src] = walls[options.wall];
    const previous = document.body.dataset.wall;
    if (previous && previous !== options.wall && !reducedMotion.matches) {
      // 旧图逐层淡出，连续换图时保留正在显示的混合画面。
      for (const surface of [document.body, panel.querySelector('.wall-preview')]) {
        const layer = document.createElement('div');
        layer.className = 'wall-out';
        layer.style.setProperty('--wall',document.body.style.getPropertyValue('--wall'));
        surface.prepend(layer);
        const fade = layer.animate({opacity:[1,0]}, {duration:420,easing:'ease-in-out',fill:'forwards'});
        fade.onfinish = fade.oncancel = () => layer.remove();
      }
    }
    document.body.style.setProperty('--wall',`url("${src}")`);
    document.body.dataset.wall = options.wall;
    document.querySelector('#wall-name').textContent = t(name);
    document.querySelector('#download-wall').href = src;
    for (const choice of panel.querySelectorAll('[data-wall]')) {
      choice.setAttribute('aria-pressed',choice.dataset.wall === options.wall);
    }
  }

  function toggle(name, key) {
    return `<label class="toggle"><span>${t(key)}</span><input type="checkbox" role="switch" name="${name}"></label>`;
  }

  function range(name, key, min, max, unit = '%', step = 1) {
    return `<label class="slider" for="pref-${name}"><span>${t(key)}</span><output for="pref-${name}" aria-hidden="true"></output>
      <input type="range" id="pref-${name}" name="${name}" min="${min}" max="${max}" step="${step}" data-unit="${unit}"></label>`;
  }

  function group(key, symbol, content) {
    return `<details open><summary>${icon(symbol)}${t(key)}${icon('chevron-down',16)}</summary>${content}</details>`;
  }

  function layoutChoice(preset) {
    const [rows,columns] = preset.split('x').map(Number);
    return `<button data-layout="${preset}"><span class="mini-grid" style="--cols:${columns}">
      ${'<i></i>'.repeat(rows * columns)}</span>${rows} × ${columns}</button>`;
  }

  function render() {
    sections.innerHTML = `
      <section role="tabpanel" id="appearance" aria-labelledby="appearance-tab">
        ${group('homeBackground','image',`
          <div class="wall-preview"><span id="wall-name"></span>
            <a id="download-wall" download title="${t('homeDownload')}" aria-label="${t('homeDownload')}">${icon('download',16)}</a>
          </div>
          <div class="walls">${Object.entries(walls).map(([key,[name,src]]) =>
            `<button data-wall="${key}" style="background-image:url(${src})" aria-label="${t(name)}" title="${t(name)}">${icon('check',14)}</button>`).join('')}</div>
          ${range('shade','homeShade',0,100)}
          ${range('blur','homeBlur',0,100)}
          ${toggle('shuffleOnLoad','homeShuffleOnLoad')}`)}
        ${group('homeFont','type',`
          ${toggle('fontShadow','homeFontShadow')}
          ${range('fontSize','homeFontSize',12,22,'px')}
          <div class="color-label">${t('homeFontColor')}<output for="font-color"></output></div>
          <div class="swatches">${colors.map(color =>
            `<button data-color="${color}" style="background:${color}" aria-label="${color}" title="${color}"></button>`).join('')}
            <label title="${t('homeCustomColor')}"><input id="font-color" type="color" name="fontColor" aria-label="${t('homeCustomColor')}"></label>
          </div>`)}
        ${group('homeClockTitle','clock-3',`
          ${toggle('clock','homeClock')}
          ${toggle('date','homeDate')}
          ${toggle('seconds','homeSeconds')}
          ${toggle('hour12','homeHour12')}
          ${range('clockSize','homeClockSize',60,140)}`)}
      </section>
      <section role="tabpanel" id="layout" aria-labelledby="layout-tab" hidden>
        ${group('homeLayout','layout-grid',`
          <div class="layouts">${presets.map(layoutChoice).join('')}
            <button data-layout="custom"><span>${icon('sliders-horizontal',21)}</span><span id="custom-name"></span></button>
          </div>
          <div id="custom-grid">${range('rows','homeRows',1,5,'')}${range('columns','homeColumns',3,9,'')}</div>
          ${range('pageLimit','homePageLimit',1,10,'')}
          ${range('spacing','homeSpacing',8,64,'px')}
          ${toggle('links','homeShowLinks')}
          ${toggle('stars','homeStars')}
          ${toggle('showAdd','homeShowAdd')}
          ${toggle('arrows','homeArrows')}
          <button id="reset-site-order" hidden>${icon('rotate-ccw',15)}${t('homeResetSiteOrder')}</button>`)}
        ${group('homePinnedSites','pin','<div id="pinned-sites"></div>')}
        ${group('homeHiddenSites','rotate-ccw','<div id="hidden-sites"></div>')}
        ${group('homeIcons','globe',`
          <label class="toggle" title="${t('homeHdIconsHint')}"><span>${t('homeHdIcons')}</span><input type="checkbox" role="switch" name="hdIcons"></label>
          ${toggle('showNames','homeShowNames')}
          ${toggle('glassIcons','homeGlassIcons')}
          ${toggle('iconShadow','homeIconShadow')}
          ${toggle('animation','homeAnimation')}
          ${range('iconRadius','homeIconRadius',0,50)}
          ${range('iconOpacity','homeIconOpacity',10,100)}
          ${range('iconSize','homeIconSize',30,100)}`)}
      </section>
      <section role="tabpanel" id="search-prefs" aria-labelledby="search-tab" hidden>
        <details id="home-quick">
          <summary>${icon('keyboard')}${t('menuQuick')}<span id="home-quick-binding"></span>${icon('chevron-down',16)}</summary>
          <div id="settings-section-quick"></div>
          <p id="quick-error" role="alert"></p>
        </details>
        ${group('homeSearchBox','search',`
          ${toggle('search','homeShowSearch')}
          ${toggle('showModes','homeShowModes')}
          ${toggle('showSubmit','homeShowSubmit')}
          ${toggle('focus','homeFocus')}
          ${toggle('remember','homeRemember')}
          <p id="remember-hint">${t('homeRememberHint')}</p>
          ${range('searchSize','homeSearchSize',50,100)}
          ${range('searchRadius','homeSearchRadius',0,50)}
          ${range('searchOpacity','homeSearchOpacity',10,100)}`)}
        ${group('homeProvider','globe',`
          <label>${t('homeMode')}<select name="mode">${[...document.querySelectorAll('[data-mode]')].map(button =>
            option(button.dataset.mode,button.textContent,options.mode)).join('')}</select></label>
          <label>${t('homeProvider')}<select name="engine"></select></label>
          <button id="manage-engines-pref" aria-haspopup="dialog">${icon('sliders-horizontal',16)}${t('manageEngines')}${icon('chevron-right',15)}</button>
          ${toggle('localMatches','homeLocalMatches')}
          <label class="toggle"><span>${t('homeSuggest')}</span><input type="checkbox" role="switch" id="suggest-toggle" aria-describedby="suggest-hint" ${Store.native ? '' : 'disabled'}></label>
          <p id="suggest-hint"></p>`)}
      </section>
      <section role="tabpanel" id="general" aria-labelledby="general-tab" hidden>
        ${group('homeInterface','panels-top-left',`
          <div id="home-themes" role="group" aria-label="${t('themeLabel')}">
            ${[['auto','themeAuto'],['light','themeLight'],['dark','themeDark']].map(([value,key]) =>
              `<button data-theme="${value}"><span>${icon('check',13)}</span>${t(key)}</button>`).join('')}
          </div>
          <label>${t('languageLabel')}<select id="home-language">
            ${option('auto',t('langAuto'))}${option('zh',t('langZh'))}${option('en',t('langEn'))}
          </select></label>
          ${range('scale','homeScale',75,125,'%',5)}
          ${range('panelScale','homePanelScale',80,125,'%',5)}
          <div class="home-version">${t('versionLabel')}<span id="home-version">OpenTag v${esc(Store.version)}</span></div>`)}
        ${group('menuBackup','download',`
          <p>${t('homeBackupHint')}</p>
          <div class="backup-actions">
            <button id="backup-export">${icon('download',16)}${t('backupExportTitle')}</button>
            <button id="backup-import" aria-haspopup="dialog">${icon('upload',16)}${t('backupImportTitle')}</button>
            <input type="file" id="backup-file" accept="${Store.backupExtension}" hidden>
          </div>
          <p id="backup-status" role="status"></p>`)}
        ${group('homeView','layout-grid',`
          ${toggle('shuffle','homeShowShuffle')}
          ${toggle('topSites','homeTopSites')}
          ${toggle('topBookmarks','homeTopBookmarks')}
          ${toggle('topHistory','homeTopHistory')}
          ${toggle('topAI','homeTopAI')}`)}
        ${group('homeTargets','external-link',`
          <p>${t('homeTargetHint')}</p>
          ${toggle('siteNewTab','homeTargetSites')}
          ${toggle('searchNewTab','homeTargetSearch')}
          ${toggle('bookmarkNewTab','homeTargetBookmarks')}
          ${toggle('historyNewTab','homeTargetHistory')}`)}
      </section>`;
  }

  function updateRange(field) {
    const text = field.value + field.dataset.unit;
    field.previousElementSibling.value = text;
    field.setAttribute('aria-valuetext',text);
    field.style.setProperty('--progress',100 * (field.valueAsNumber - field.min) / (field.max - field.min) + '%');
  }

  function sync() {
    syncInterface();
    if (!panel.open && !document.querySelector('#search-prefs').hidden) ShortcutSettings.refresh();
    for (const field of sections.querySelectorAll('[name]')) {
      if (field.type === 'checkbox') field.checked = options[field.name];
      else field.value = options[field.name];
      if (field.type === 'range') updateRange(field);
    }
    for (const choice of sections.querySelectorAll('[data-layout]')) {
      choice.setAttribute('aria-pressed',choice.dataset.layout === options.layout);
    }
    document.querySelector('#custom-grid').hidden = options.layout !== 'custom';
    document.querySelector('#custom-name').textContent = `${t('homeCustom')} ${options.rows}×${options.columns}`;
    for (const choice of sections.querySelectorAll('[data-color]')) {
      choice.setAttribute('aria-pressed',choice.dataset.color === options.fontColor);
    }
    document.querySelector('.color-label output').value = options.fontColor.toUpperCase();
  }

  function syncInterface() {
    for (const button of sections.querySelectorAll('[data-theme]')) {
      button.setAttribute('aria-pressed',button.dataset.theme === Store.themePref());
    }
    document.querySelector('#home-language').value = I18n.pref();
  }

  function showImport(title,body,{label,submit}) {
    const dialog = document.querySelector('#import-backup');
    const form = dialog.querySelector('form');
    form.innerHTML = `<strong id="import-title">${esc(title)}</strong>
      <div class="import-options">${body}</div>
      <div role="alert"></div>
      <div class="controls">
        <button type="button">${t('cancel')}</button>
        <button type="submit">${esc(label)}</button>
      </div>`;
    form.querySelector('[type=button]').onclick = () => dialog.close();
    form.onsubmit = async event => {
      event.preventDefault();
      setBusy(event.submitter,true);
      try {
        await submit(Object.fromEntries(new FormData(form)));
        dialog.close();
      } catch (error) {
        form.querySelector('[role=alert]').textContent = error.message;
        setBusy(event.submitter,false);
      }
    };
    dialog.onclose = () => {
      form.onsubmit = null;
      form.replaceChildren();
      document.querySelector('#backup-import').focus({preventScroll:true});
    };
    dialog.showModal();
  }

  function backupStatus(message,failed = false) {
    const status = document.querySelector('#backup-status');
    status.classList.toggle('failed',failed);
    status.textContent = message;
    status.scrollIntoView({block:'nearest'});
  }

  function init(changed,showSiteLists) {
    let quickController;
    function mountSections() {
      render();
      const language = document.querySelector('#home-language');
      language.onchange = async () => {
        await Store.language(language.value);
        translate();
        document.querySelector('#home-language').focus();
      };
      const quick = document.querySelector('#home-quick');
      quick.ontoggle = () => {
        quickController?.abort();
        const content = quick.querySelector('#settings-section-quick');
        if (!quick.open) return;
        quickController = new AbortController();
        content.innerHTML = ShortcutSettings.html();
        const error = document.querySelector('#quick-error');
        error.textContent = '';
        ShortcutSettings.mount(quickController.signal,err => { error.textContent = err.message; });
      };
      bindBackup({
        show:showImport,
        report:error => backupStatus(error.message,true),
        notify:backupStatus,
        async imported({settingsRestored}) {
          if (settingsRestored) translate();
          await changed('import');
        }
      });
      document.querySelector('#reset-site-order').onclick = () => {
        options.siteOrder = [];
        saveSites();
        changed('sites');
        document.querySelector('#layout-tab').focus();
      };
      // 拖动时缩放侧栏会让滑块偏离指针，松手后再应用。
      sections.querySelector('[name=panelScale]').onchange = event => change('panelScale',event.target.valueAsNumber);
    }
    function translate() {
      const active = tabs.querySelector('[aria-selected=true]');
      const scroll = sections.scrollTop;
      const groups = [...sections.querySelectorAll('details')].map(group => group.open);
      quickController?.abort();
      I18n.apply();
      mountSections();
      sections.querySelectorAll('details').forEach((group,i) => { group.open = groups[i]; });
      selectTab(active);
      applyWall();
      sync();
      changed('language');
      sections.scrollTop = scroll;
    }
    mountSections();
    if (Store.native) ShortcutSettings.refresh();
    Store.watchInterface(syncInterface,translate);
    window.addEventListener('storage',event => {
      if (event.key !== 'home') return;
      options.hdIcons = SiteIcons.enabled;
      if (panel.open) sections.querySelector('[name=hdIcons]').checked = options.hdIcons;
      const {engine,engines,pinnedSites,hiddenSites,siteOrder} = {...defaults,...JSON.parse(event.newValue)};
      if (JSON.stringify([pinnedSites,hiddenSites,siteOrder]) !== JSON.stringify([options.pinnedSites,options.hiddenSites,options.siteOrder])) {
        Object.assign(options,{pinnedSites,hiddenSites,siteOrder});
        changed('sites');
      }
      if (engine !== options.engine || JSON.stringify(engines) !== JSON.stringify(options.engines)) {
        Object.assign(options,{engine,engines});
        changed('engine');
      }
    });
    if (options.shuffleOnLoad) shuffle();
    else applyWall();
    document.querySelector('#shuffle').onclick = shuffle;
    panel.addEventListener('close',() => { document.querySelector('#home-quick').open = false; });
    document.querySelector('#close-prefs').onclick = document.querySelector('#done').onclick = () => panel.close();
    panel.onclick = event => {
      if (event.target === panel && !panel.matches(':hover')) panel.close();
    };
    function selectTab(tab) {
      for (const button of tabs.children) {
        const active = button === tab;
        button.setAttribute('aria-selected',active);
        button.tabIndex = active ? 0 : -1;
        document.getElementById(button.getAttribute('aria-controls')).hidden = !active;
      }
      if (tab.id === 'layout-tab') showSiteLists();
      if (tab.id === 'search-tab') ShortcutSettings.refresh();
      else document.querySelector('#home-quick').open = false;
      sections.scrollTop = 0;
      tab.focus();
    }
    tabs.onclick = event => {
      if (event.target.matches('button')) selectTab(event.target);
    };
    tabs.onkeydown = event => {
      if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      const buttons = [...tabs.children];
      const next = buttons.indexOf(event.target) + (event.key === 'ArrowRight' ? 1 : -1);
      selectTab(buttons.at(next % buttons.length));
    };
    function change(name,value) {
      options[name] = value;
      save();
      if (name === 'wall') applyWall();
      if (['layout','rows','columns','fontColor'].includes(name)) sync();
      changed(name);
    }
    sections.onclick = event => {
      const button = event.target.closest('button');
      if (!button) return;
      const {wall,layout,color,theme} = button.dataset;
      if (theme) Store.theme(theme).then(syncInterface);
      if (wall) change('wall',wall);
      if (layout) change('layout',layout);
      if (color) change('fontColor',color);
    };
    sections.oninput = ({target:field}) => {
      if (!field.name) return;
      if (field.type === 'range') {
        updateRange(field);
        if (field.name !== 'panelScale') change(field.name,field.valueAsNumber);
      } else change(field.name,field.type === 'checkbox' ? field.checked : field.value);
    };
    const reset = document.querySelector('#reset-home');
    document.querySelector('#reset').onclick = () => reset.showModal();
    reset.onsubmit = event => {
      if (event.submitter.value !== 'reset') return;
      Object.assign(options,defaults,{engines:HomeEngines.reset()});
      if (options.engines) save();
      else localStorage.removeItem('home');
      applyWall();
      sync();
      changed('reset');
    };
  }

  return {options,save,saveSites,init,sync};
})();
