function mountQuickOverlay(url, token) {
  if (globalThis.openTagOverlay?.isConnected) return true;
  return new Promise(resolve => {
    const host = document.createElement('div');
    const root = host.attachShadow({mode:'closed'});
    const dialog = document.createElement('dialog');
    const frame = document.createElement('iframe');
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`
      :host { all: initial !important; position: fixed !important; }
      dialog { position: fixed; inset: 0; margin: auto; width: min(820px, 94vw); height: min(550px, 90dvh);
        max-width: none; max-height: none; padding: 0; border: 0; border-radius: 18px; overflow: hidden; background: white;
        box-shadow: 0 18px 70px #0c173a42; }
      dialog::backdrop { background: #101b443d; }
      iframe { display: block; width: 100%; height: 100%; border: 0; }
    `);
    root.adoptedStyleSheets = [sheet];
    dialog.setAttribute('aria-label','快捷搜索书签');
    frame.title = 'OpenTag 快捷搜索';
    frame.src = url;
    const channel = new MessageChannel();
    const timer = setTimeout(() => close(false), 1800);
    const dismiss = () => close(true);
    function close(handled) {
      clearTimeout(timer);
      channel.port1.close();
      window.removeEventListener('pagehide', dismiss);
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
    dialog.append(frame);
    root.append(dialog);
    document.documentElement.append(host);
    globalThis.openTagOverlay = host;
  });
}
