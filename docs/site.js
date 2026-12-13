const english = new URLSearchParams(location.search).get('lang') === 'en';
if (english) {
  document.documentElement.lang = 'en';
  document.title = 'OpenTag – Bookmark Manager';
  for (const element of document.querySelectorAll('[data-en]')) element.textContent = element.dataset.en;
  for (const link of document.querySelectorAll('[href="privacy.html"]')) link.href = 'privacy.html#en';
  document.querySelector('#language').href = '?lang=zh';
}

const screenImage = document.querySelector('#screen');
const buttons = document.querySelectorAll('[data-image]');
screenImage.alt = buttons[0].textContent;
for (const button of buttons) {
  button.onclick = () => {
    for (const choice of buttons) choice.setAttribute('aria-pressed', String(choice === button));
    screenImage.src = `images/${button.dataset.image}.png`;
    screenImage.alt = button.textContent;
  };
}
