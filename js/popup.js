// 單字解析視窗。資料已隨文章載入，點擊時直接顯示，不連線。
import { store } from './store.js';
import { h, icon, speakButton, toast } from './ui.js';

const box = document.getElementById('popup');
let anchor = null;

export function closePopup({ refocus = false } = {}) {
  if (box.hidden) return;
  box.hidden = true;
  anchor?.classList.remove('on');
  if (refocus) anchor?.focus();
  anchor = null;
}

export function openPopup(target, article, { focus = false } = {}) {
  closePopup();
  anchor = target;
  anchor.classList.add('on');
  const lemma = target.dataset.lemma;
  const e = article.dict[lemma];
  const shown = target.textContent;
  const changed = shown.toLowerCase() !== e.word.toLowerCase();

  const save = h('button', { type: 'button', onclick: toggle });
  function paint() {
    const saved = store.has(lemma);
    save.className = saved ? 'btn quiet' : 'btn';
    save.textContent = saved ? '從單字本移除' : '加入單字本';
  }
  function toggle() {
    const saved = store.has(lemma);
    const ok = saved ? store.remove(lemma) : store.add(lemma, e);
    toast(!ok ? '瀏覽器無法儲存，關閉頁面後會遺失' : saved ? '已從單字本移除' : '已加入單字本');
    paint();
  }
  paint();

  const sense = target.dataset.body !== undefined && e.sense;
  box.replaceChildren(
    h('div', { class: 'top' },
      h('div', {},
        h('h2', { lang: 'en' }, e.word),
        e.ipa && h('p', { class: 'ipa' }, `/${e.ipa}/`),
        changed && h('p', { class: 'form' }, '文中形式：', h('span', { lang: 'en' }, shown))),
      h('div', { class: 'buttons' },
        speakButton(e.word),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': '關閉', onclick: () => closePopup({ refocus: true }) }, icon('close')))),
    h('dl', {},
      h('dt', {}, '詞性'), h('dd', {}, e.pos),
      sense && [h('dt', {}, '句中意思'), h('dd', {}, h('b', {}, sense))],
      h('dt', {}, '釋義'), h('dd', {}, e.zh),
      e.ex && [h('dt', {}, '例句'), h('dd', { class: 'ex', lang: 'en' }, e.ex)]),
    save);
  box.hidden = false;
  box.scrollTop = 0;
  place();
  if (focus) box.focus();
}

function place() {
  box.style.left = box.style.top = '';
  if (!matchMedia('(min-width: 40rem)').matches) {
    // 手機版視窗貼底：若蓋住點擊的字，就把頁面往上捲。
    const over = anchor.getBoundingClientRect().bottom + 24 - box.getBoundingClientRect().top;
    if (over > 0) scrollBy({ top: over });
    return;
  }
  const a = anchor.getBoundingClientRect();
  const { width, height } = box.getBoundingClientRect();
  const left = Math.min(Math.max(12, a.left - 16), innerWidth - width - 12);
  const below = a.bottom + 8;
  const top = below + height < innerHeight - 12 ? below : Math.max(12, a.top - height - 8);
  box.style.left = `${left}px`;
  box.style.top = `${top}px`;
}

document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePopup({ refocus: true }); });
document.addEventListener('pointerdown', (e) => {
  if (!box.contains(e.target) && !e.target.closest?.('.w')) closePopup();
});
addEventListener('resize', () => closePopup());
// 桌機版視窗固定在畫面上，捲動後會離開原本的字，直接關閉。
addEventListener('scroll', () => {
  if (box.hidden || !matchMedia('(min-width: 40rem)').matches) return;
  const r = anchor.getBoundingClientRect();
  if (r.bottom < 0 || r.top > innerHeight) closePopup();
  else place();
}, { passive: true });

// 讓頁面上所有英文單字都能開啟視窗。
export function bindWords(root, article) {
  root.addEventListener('click', (e) => {
    const w = e.target.closest('.w');
    if (!w) return;
    e.preventDefault(); // 選項裡的單字：只查字，不要順便選取答案
    if (w === anchor) closePopup();
    else openPopup(w, article);
  });
  root.addEventListener('keydown', (e) => {
    if (!e.target.classList.contains('w') || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    openPopup(e.target, article, { focus: true });
  });
}
