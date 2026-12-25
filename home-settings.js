const HomeSettings = (() => {
  const defaults = {
    wall:'forest', shade:28, blur:0, shuffleOnLoad:false, shuffle:true,
    fontShadow:true, fontSize:14, fontColor:'#ffffff',
    clock:true, date:true, seconds:false, hour12:false, clockSize:100,
    links:true, stars:false, layout:'2x6', rows:3, columns:6, spacing:32, showAdd:true,
    showNames:true, hdIcons:true, glassIcons:false, iconShadow:true, animation:false, iconRadius:50, iconOpacity:100, iconSize:60,
    engine:'google', mode:'web', search:true, showModes:true, showSubmit:true, remember:false,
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

  function shuffle() {
    const choices = Object.keys(walls).filter(key => key !== options.wall);
    options.wall = choices[Math.floor(Math.random() * choices.length)];
    save();
    applyWall();
  }

  function applyWall() {
    const [name,src] = walls[options.wall];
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

  function render(providers) {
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
          ${range('spacing','homeSpacing',8,64,'px')}
          ${toggle('links','homeShowLinks')}
          ${toggle('stars','homeStars')}
          ${toggle('showAdd','homeShowAdd')}
          ${toggle('arrows','homeArrows')}`)}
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
          <label>${t('homeProvider')}<select name="engine">${Object.entries(providers).map(([key,provider]) =>
            option(key,provider.name,options.engine)).join('')}</select></label>
          ${toggle('localMatches','homeLocalMatches')}
          <label class="toggle"><span>${t('homeSuggest')}</span><input type="checkbox" role="switch" id="suggest-toggle" aria-describedby="suggest-hint" ${Store.native ? '' : 'disabled'}></label>
          <p id="suggest-hint"></p>`)}
      </section>
      <section role="tabpanel" id="general" aria-labelledby="general-tab" hidden>
        ${group('homeView','panels-top-left',`
          ${range('scale','homeScale',75,125,'%',5)}
          ${range('panelScale','homePanelScale',80,125,'%',5)}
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

  function selectTab(tab) {
    for (const button of tabs.children) {
      const active = button === tab;
      button.setAttribute('aria-selected',active);
      button.tabIndex = active ? 0 : -1;
      document.getElementById(button.getAttribute('aria-controls')).hidden = !active;
    }
    sections.scrollTop = 0;
    tab.focus();
  }

  function init(providers, changed) {
    render(providers);
    window.addEventListener('storage',event => {
      if (event.key !== 'home') return;
      options.hdIcons = SiteIcons.enabled;
      if (panel.open) sections.querySelector('[name=hdIcons]').checked = options.hdIcons;
    });
    if (options.shuffleOnLoad) shuffle();
    else applyWall();
    document.querySelector('#shuffle').onclick = shuffle;
    document.querySelector('#close-prefs').onclick = document.querySelector('#done').onclick = () => panel.close();
    panel.onclick = event => {
      if (event.target === panel && !panel.matches(':hover')) panel.close();
    };
    tabs.onclick = event => {
      if (event.target.matches('button')) selectTab(event.target);
    };
    tabs.onkeydown = event => {
      if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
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
      const {wall,layout,color} = button.dataset;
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
    // 拖动时缩放侧栏会让滑块偏离指针，松手后再应用。
    sections.querySelector('[name=panelScale]').onchange = event => change('panelScale',event.target.valueAsNumber);
    const reset = document.querySelector('#reset-home');
    document.querySelector('#reset').onclick = () => reset.showModal();
    reset.onsubmit = event => {
      if (event.submitter.value !== 'reset') return;
      Object.assign(options,defaults);
      localStorage.removeItem('home');
      for (const engine of Object.keys(providers)) localStorage.removeItem('suggest:' + engine);
      applyWall();
      sync();
      changed('reset');
    };
  }

  return {options,save,init,sync};
})();
