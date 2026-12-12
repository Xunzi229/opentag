const escapeMap = {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'};
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => escapeMap[char]);
const icon = (name, size = 18) => `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;

function siteIcon(item) {
  const brand = siteBrands.get(item.host);
  let source = '';
  if (brand) source = `assets/sites/${brand}.png`;
  else if (Store.native && Core.safeUrl(item.url)) source = chrome.runtime.getURL('_favicon/') + '?pageUrl=' + encodeURIComponent(item.url) + '&size=64';
  return source ? `<img class="site-icon" src="${esc(source)}" loading="lazy" alt="">` : `<span class="site-icon initial">${esc((item.host || item.title || '?')[0].toUpperCase())}</span>`;
}
