const escapeMap = {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'};
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => escapeMap[char]);
const icon = (name, size = 18) => `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function pressWave(event) {
  if (reducedMotion.matches || event.button !== 0) return;
  const button = event.target.closest('button:enabled, .quick-item');
  if (!button) return;
  button.classList.remove('press-wave');
  const rect = button.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const keyboard = event.type === 'click';
  button.style.setProperty('--press-x', keyboard ? '50%' : `${100 * (event.clientX - rect.left) / rect.width}%`);
  button.style.setProperty('--press-y', keyboard ? '50%' : `${100 * (event.clientY - rect.top) / rect.height}%`);
  button.classList.add('press-wave');
}

document.addEventListener('pointerdown', pressWave, {passive:true});
document.addEventListener('click', event => { if (!event.detail) pressWave(event); }, true);
function clearPress(event) {
  if (event.animationName === 'press-wave') event.target.classList.remove('press-wave');
}
document.addEventListener('animationend', clearPress);
document.addEventListener('animationcancel', event => {
  if (event.animationName === 'press-wave' && (reducedMotion.matches || !event.target.getClientRects().length)) clearPress(event);
});

function setBusy(button, busy) {
  button.disabled = busy;
  if (busy) button.setAttribute('aria-busy','true');
  else button.removeAttribute('aria-busy');
}

function siteIcon(item) {
  const brand = siteBrands.get(item.host);
  let source = '';
  if (brand) source = `assets/sites/${brand}.png`;
  else if (Store.native && Core.safeUrl(item.url)) source = chrome.runtime.getURL('_favicon/') + '?pageUrl=' + encodeURIComponent(item.url) + '&size=64';
  return source ? `<img class="site-icon" src="${esc(source)}" loading="lazy" alt="">` : `<span class="site-icon initial">${esc((item.host || item.title || '?')[0].toUpperCase())}</span>`;
}
