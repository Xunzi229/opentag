function mountQuickOverlay(url, token, opacity = 50) {
  if (globalThis.openTagOverlay?.isConnected) return true;
  const pct = Math.min(100, Math.max(40, Math.round(Number(opacity) || 50)));
  const alpha = pct / 100;
  const blur = pct < 100 ? Math.round(12 + (100 - pct) * 0.16) : 0;
  return new Promise(resolve => {
    const host = document.createElement('div');
    const root = host.attachShadow({mode:'closed'});
    const dialog = document.createElement('dialog');
    const frame = document.createElement('iframe');
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`
      :host { all: initial !important; position: fixed !important; color-scheme: light; }
      dialog { position: fixed; inset: 0; margin: auto; width: min(820px, 94vw); height: min(550px, 90dvh);
        max-width: none; max-height: none; padding: 0; border: 0; border-radius: 18px; overflow: hidden;
        color-scheme: light; background: rgba(255, 255, 255, ${alpha});
        ${blur ? `backdrop-filter: blur(${blur}px) saturate(160%); -webkit-backdrop-filter: blur(${blur}px) saturate(160%);` : ''}
        box-shadow: 0 18px 70px #0c173a42${pct < 100 ? ', inset 0 0 0 1px rgba(255, 255, 255, 0.55)' : ''}; }
      dialog::backdrop { background: #101b443d; }
      iframe { display: block; width: 100%; height: 100%; border: 0; color-scheme: light; background: transparent; }
    `);
    root.adoptedStyleSheets = [sheet];
    dialog.setAttribute('aria-label','快捷搜索书签');
    frame.title = 'OpenTag 快捷搜索';
    frame.allow = 'clipboard-write';
    frame.src = url;
    const channel = new MessageChannel();
    const timer = setTimeout(() => close(false), 1800);
    const dismiss = () => close(true);
    const onVisibility = () => { if (document.hidden) dismiss(); };
    function close(handled) {
      clearTimeout(timer);
      channel.port1.close();
      window.removeEventListener('pagehide', dismiss);
      document.removeEventListener('visibilitychange', onVisibility);
      dialog.close();
      host.remove();
      delete globalThis.openTagOverlay;
      resolve(handled);
    }
    channel.port1.onmessage = event => {
      if (event.data === 'close') return dismiss();
      if (event.data !== 'ready' || !host.isConnected) return;
      clearTimeout(timer);
      dialog.showModal();
      frame.focus();
      channel.port1.postMessage('focus');
      resolve(true);
    };
    frame.addEventListener('load', () => {
      frame.contentWindow.postMessage({type:'opentag-quick', token}, new URL(url).origin, [channel.port2]);
    }, {once:true});
    dialog.addEventListener('click', dismiss);
    dialog.addEventListener('cancel', dismiss);
    window.addEventListener('pagehide', dismiss);
    document.addEventListener('visibilitychange', onVisibility);
    dialog.append(frame);
    root.append(dialog);
    document.documentElement.append(host);
    globalThis.openTagOverlay = host;
  });
}
