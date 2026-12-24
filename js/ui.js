// 小工具：建立元素、圖示、發音、提示訊息，以及可點擊的英文單字。
import { tokenize } from './words.js';
import { store } from './store.js';

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}

const PATHS = {
  sound: 'M4 9v6h4l5 4V5L8 9H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12',
  close: 'M6 6l12 12M18 6L6 18',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z',
  sun: 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19',
};
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', PATHS[name]);
  svg.append(path);
  return svg;
}

let toastTimer;
export function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3000);
}

export function speak(text) {
  if (!('speechSynthesis' in window)) return toast('這個瀏覽器不支援發音');
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US';
  u.rate = 0.9;
  const voice = speechSynthesis.getVoices().find((v) => v.lang.replace('_', '-') === 'en-US');
  if (voice) u.voice = voice;
  speechSynthesis.speak(u);
}

export const speakButton = (word) =>
  h('button', { type: 'button', class: 'icon-btn', 'aria-label': `播放 ${word} 的發音`, onclick: () => speak(word) }, icon('sound'));

// 把一段文字變成節點，字典裡有的英文字都包成可點擊的 <span>。
export function clickable(article, text, { body = false } = {}) {
  return tokenize(text).map((t) => {
    const lemma = t.word && (article.forms[t.word] ?? t.word);
    if (!lemma || !Object.hasOwn(article.dict, lemma)) return t.text;
    return h('span', {
      class: store.has(lemma) ? 'w saved' : 'w', lang: 'en', role: 'button', tabindex: '-1',
      'data-lemma': lemma, 'data-body': body,
    }, t.text);
  });
}

// 每個區塊只有一個 Tab 停駐點，用左右方向鍵在單字間移動，避免要按幾百次 Tab。
export function wordGroup(el) {
  el.querySelector('.w')?.setAttribute('tabindex', '0');
  el.addEventListener('keydown', (e) => {
    if (!e.target.classList.contains('w') || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    const all = [...el.querySelectorAll('.w')];
    const next = all[all.indexOf(e.target) + (e.key === 'ArrowRight' ? 1 : -1)];
    if (!next) return;
    e.target.tabIndex = -1;
    next.tabIndex = 0;
    next.focus();
  });
  return el;
}
