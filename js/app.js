import { store, prefs } from './store.js';
import { h, icon, toast, speakButton, clickable, wordGroup } from './ui.js';
import { bindWords, closePopup } from './popup.js';
import { renderQuiz } from './quiz.js';
import { syncEnabled, startSync } from './sync.js';

const LEVELS = {
  beginner: ['初級', '多益 400–600'],
  intermediate: ['中級', '多益 600–800'],
  advanced: ['高級', '多益 800 以上'],
};
const TOPICS = { health: '醫療護理', tech: '科技科學', culture: '生活文化' };

const main = document.getElementById('main');
const levelName = (a) => LEVELS[a.level][0];
const dateOf = (d) => (typeof d === 'number' ? new Date(d) : new Date(`${d}T00:00:00`));
const longDate = (d) => dateOf(d).toLocaleDateString('zh-TW', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
const dayKey = (ms) => new Date(ms).toLocaleDateString('sv');

const cache = new Map();
function load(path) {
  if (!cache.has(path)) {
    const p = fetch(`data/${path}`, { cache: 'no-cache' }).then((r) => {
      if (!r.ok) throw Object.assign(new Error(r.statusText), { status: r.status });
      return r.json();
    });
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return cache.get(path);
}

/* ---------- 首頁 ---------- */
async function home() {
  const { editions: [latest] } = await load('index.json');
  const stories = h('div', { class: 'stories' });
  const buttons = Object.entries(LEVELS).map(([key, [name, range]]) =>
    h('button', { type: 'button', 'data-level': key, onclick: () => pick(key) }, h('b', {}, name), h('span', {}, range)));

  function pick(level) {
    prefs.set({ level });
    buttons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.level === level));
    stories.replaceChildren(...latest.articles.filter((a) => a.level === level).map((a) => {
      const best = store.best(a.id);
      return h('article', { class: 'story' },
        h('p', { class: 'topic' }, TOPICS[a.topic]),
        h('h2', { lang: 'en' }, h('a', { href: `#/a/${a.id}` }, a.title)),
        h('p', { class: 'zh' }, a.titleZh),
        h('p', { class: 'lead', lang: 'en' }, a.lead),
        best !== undefined && h('p', { class: 'best' }, `最高分 ${best} / 10`));
    }));
  }
  const level = prefs.get().level;
  pick(LEVELS[level] ? level : 'beginner');
  return {
    title: '每日英文新聞',
    nodes: [
      h('div', { class: 'masthead' }, h('h1', { lang: 'en' }, 'Read the news.'), h('p', {}, `${longDate(latest.date)}，選一個難度開始讀`)),
      h('div', { class: 'levels', role: 'group', 'aria-label': '選擇難度' }, buttons),
      stories,
    ],
  };
}

async function archive() {
  const { editions } = await load('index.json');
  return {
    title: '歷史文章',
    nodes: [h('div', { class: 'narrow' }, h('h1', { class: 'page-title' }, '歷史文章'),
      editions.map(({ date, articles }) => h('section', { class: 'archive-day' },
        h('h2', {}, longDate(date)),
        Object.keys(LEVELS).map((level) => [
          h('h3', {}, LEVELS[level][0]),
          h('ul', {}, articles.filter((a) => a.level === level).map((a) =>
            h('li', {}, h('a', { href: `#/a/${a.id}`, lang: 'en' }, a.title)))),
        ]))))],
  };
}

/* ---------- 文章 ---------- */
async function article(id) {
  if (!/^\d{4}-\d{2}-\d{2}\/[a-z]+-[a-z]+$/.test(id)) throw Object.assign(new Error(), { status: 404 });
  const a = await load(`${id}.json`);
  const en = (text) => clickable(a, text, { body: true });

  const paras = a.paragraphs.map((p) => ({
    node: h('div', { class: 'para' }, h('p', { class: 'en', lang: 'en' }, en(p.en)), h('p', { class: 'zh' }, clickable(a, p.zh))),
  }));
  const full = h('details', { class: 'full' }, h('summary', {}, '完整中文翻譯'), a.paragraphs.map((p) => h('p', {}, clickable(a, p.zh))));

  const toggle = h('input', { type: 'checkbox', role: 'switch', onchange: () => { prefs.set({ inline: toggle.checked }); showZh(); } });
  toggle.checked = prefs.get().inline === true;
  function showZh() {
    paras.forEach(({ node }) => { node.lastChild.hidden = !toggle.checked; });
    full.hidden = toggle.checked;
  }
  showZh();

  const size = () => Number(document.documentElement.dataset.size ?? 2);
  const smaller = h('button', { type: 'button', 'aria-label': '縮小字級', onclick: () => resize(-1) }, 'A');
  const larger = h('button', { type: 'button', 'aria-label': '放大字級', onclick: () => resize(1) }, 'A');
  function resize(step) {
    const next = Math.min(4, Math.max(1, size() + step));
    document.documentElement.dataset.size = next;
    prefs.set({ size: next });
    smaller.disabled = next === 1;
    larger.disabled = next === 4;
  }
  resize(0);

  const root = h('div', { class: 'narrow' },
    wordGroup(h('div', { class: 'head' },
      h('p', { class: 'meta' }, `${levelName(a)}，${TOPICS[a.topic]}，${longDate(a.date)}`),
      h('h1', { lang: 'en' }, en(a.title)),
      h('p', { class: 'zh' }, clickable(a, a.titleZh)))),
    h('div', { class: 'tools' }, h('label', { class: 'switch' }, toggle, '逐段翻譯'), h('div', { class: 'sizes' }, smaller, larger)),
    wordGroup(h('div', { class: 'text' }, paras.map((p) => p.node))),
    full,
    h('p', { class: 'source' }, 'AI 改寫，原始報導：', h('a', { href: a.source.url, target: '_blank', rel: 'noopener' }, `${a.source.name}（${a.source.date}）`)),
    renderQuiz(a));
  bindWords(root, a);
  return { title: a.title, nodes: [root] };
}

/* ---------- 單字本 ---------- */
let account = { user: null, state: 'out' };

async function words() {
  const search = h('input', { type: 'search', placeholder: '搜尋單字或中文', 'aria-label': '搜尋單字本', oninput: draw });
  const list = h('div');
  const sync = h('p', { class: 'sync' });
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: restore });

  function draw() {
    sync.textContent = !syncEnabled ? '單字目前只存在這個瀏覽器，請定期匯出備份。'
      : !account.user ? '單字目前只存在這個瀏覽器。登入後會自動合併並跨裝置同步。'
      : account.state === 'error' ? '同步失敗，單字先存在這個瀏覽器，連線恢復後重新整理即可再試。'
      : account.state === 'syncing' ? '同步中…' : '已同步到你的帳號。';
    const key = search.value.trim().toLowerCase();
    const all = store.list().sort((x, y) => y.added - x.added);
    const hits = all.filter((e) => !key || e.word.toLowerCase().includes(key) || e.zh.includes(key));
    if (!hits.length) {
      list.replaceChildren(h('p', { class: 'state' }, all.length ? '找不到符合的單字。' : account.state === 'syncing' ? '正在讀取你的單字本…' : '單字本還是空的。讀文章時點任何英文單字，就能加進來。'));
      return;
    }
    list.replaceChildren(...Object.entries(Object.groupBy(hits, (e) => dayKey(e.added))).map(([day, items]) =>
      h('section', { class: 'day' },
        h('h2', {}, longDate(day), h('span', {}, `${items.length} 個字`)),
        h('ul', {}, items.map((e) => h('li', {},
          h('div', {}, h('p', {}, h('span', { class: 'word', lang: 'en' }, e.word), h('span', { class: 'pos' }, e.pos)), h('p', {}, e.zh)),
          h('div', { class: 'acts' }, speakButton(e.word),
            h('button', { type: 'button', class: 'icon-btn', 'aria-label': `刪除 ${e.word}`, onclick: () => { store.remove(e.key); toast(`已刪除 ${e.word}`); } }, icon('trash')))))))));
  }
  function backup() {
    const words = Object.fromEntries(store.list().map(({ key, ...e }) => [key, e]));
    const url = URL.createObjectURL(new Blob([JSON.stringify({ app: 'en-learn', words }, null, 1)], { type: 'application/json' }));
    h('a', { href: url, download: `en-learn-${dayKey(Date.now())}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function restore() {
    try {
      const raw = JSON.parse(await file.files[0].text());
      if (raw?.app !== 'en-learn') throw new Error();
      toast(`匯入完成，新增 ${store.importWords(raw.words)} 個字`);
    } catch {
      toast('無法匯入，請選擇從這裡匯出的檔案');
    }
    file.value = '';
  }
  draw();
  return {
    title: '單字本',
    refresh: draw,
    nodes: [h('div', { class: 'narrow' }, h('h1', { class: 'page-title' }, '單字本'), sync,
      h('div', { class: 'words-tools' }, search,
        h('button', { type: 'button', class: 'link', onclick: backup }, '匯出'),
        h('button', { type: 'button', class: 'link', onclick: () => file.click() }, '匯入'), file),
      list)],
  };
}

/* ---------- 路由 ---------- */
let refresh = null;
let visit = 0;
async function route() {
  const mine = ++visit;
  closePopup();
  const path = location.hash.slice(2);
  document.querySelectorAll('[data-nav]').forEach((el) => {
    if (el.dataset.nav === path) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current');
  });
  let view;
  try {
    view = path === 'words' ? await words() : path === 'archive' ? await archive()
      : path.startsWith('a/') ? await article(path.slice(2)) : await home();
  } catch (e) {
    view = {
      title: '無法載入',
      nodes: [h('div', { class: 'state' },
        h('p', {}, e.status === 404 ? '找不到這篇文章。' : '內容載入失敗，請檢查網路後再試一次。'),
        e.status === 404 ? h('a', { class: 'link', href: '#/' }, '回到今日新聞') : h('button', { type: 'button', class: 'link', onclick: route }, '重新載入'))],
    };
  }
  if (mine !== visit) return; // 載入途中使用者已經換頁
  refresh = view.refresh ?? null;
  document.title = `${view.title}｜En Learn`;
  main.replaceChildren(...view.nodes);
  scrollTo(0, 0);
  if (visit > 1) main.focus({ preventScroll: true });
}

/* ---------- 頁首 ---------- */
function paintCount() {
  const n = store.list().length;
  const el = document.getElementById('word-count');
  el.hidden = !n;
  el.textContent = n;
}
store.onChange(() => {
  paintCount();
  refresh?.();
  document.querySelectorAll('.w').forEach((w) => w.classList.toggle('saved', store.has(w.dataset.lemma)));
});

const darkQuery = matchMedia('(prefers-color-scheme: dark)');
const themeBtn = document.getElementById('theme');
const isDark = () => (document.documentElement.dataset.theme ?? (darkQuery.matches ? 'dark' : 'light')) === 'dark';
function paintTheme() {
  themeBtn.replaceChildren(icon(isDark() ? 'sun' : 'moon'));
  themeBtn.setAttribute('aria-label', isDark() ? '切換為淺色模式' : '切換為深色模式');
}
themeBtn.addEventListener('click', () => {
  const theme = isDark() ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  prefs.set({ theme });
  paintTheme();
});
darkQuery.addEventListener('change', paintTheme);

function setupAccount() {
  if (!syncEnabled) return;
  const btn = document.getElementById('account');
  btn.hidden = false;
  btn.textContent = '登入';
  btn.disabled = true; // SDK 先載好，點擊時才能立刻開啟登入視窗而不被瀏覽器擋下
  startSync((status) => {
    account = status;
    btn.disabled = false;
    btn.textContent = status.user ? '登出' : '登入';
    btn.title = status.user?.email ?? '';
    refresh?.();
  }).then((session) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        if (!account.user) { await session.signIn(); toast('已登入，單字會自動同步'); }
        else toast((await session.signOut()) ? '已登出' : '還有單字沒上傳完，請確認網路後再登出');
      } catch (e) {
        if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e.code)) toast('登入沒有成功，請再試一次');
      }
      btn.disabled = false;
    });
  }).catch(() => { btn.hidden = true; toast('登入服務暫時無法使用，單字會先存在瀏覽器'); });
}

// 「跳到內容」不能用網址雜湊，否則會被當成換頁。
document.getElementById('skip').addEventListener('click', (e) => { e.preventDefault(); main.focus(); });
addEventListener('hashchange', route);
paintTheme();
paintCount();
route();
setupAccount();
