// 單字本、最高分與偏好設定。單字用「更新時間較新者為準」合併，刪除會留下記號，才能跨裝置同步。
const KEY = 'enlearn.data';
const PREFS = 'enlearn.prefs';
const WORD_KEY = /^[\p{Script=Latin}'.]{1,60}$/u;
const ARTICLE_ID = /^\d{4}-\d{2}-\d{2}\/[a-z]+-[a-z]+$/;

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)) ?? {}; } catch { return {}; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

const cut = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const isTime = (v) => Number.isFinite(v) && v > 0 && v < 8.64e15;

// 匯入檔與雲端資料都先經過這裡，格式不對的直接丟掉。
export function cleanWords(raw) {
  const out = {};
  for (const [key, e] of Object.entries(raw && typeof raw === 'object' ? raw : {})) {
    if (!WORD_KEY.test(key) || !e || !isTime(e.t)) continue;
    if (e.del) out[key] = { t: e.t, del: true };
    else if (cut(e.word, 60) && cut(e.zh, 200) && isTime(e.added)) {
      out[key] = { word: cut(e.word, 60), pos: cut(e.pos, 40), zh: cut(e.zh, 200), ipa: cut(e.ipa, 80), added: e.added, t: e.t, del: false };
    }
  }
  return out;
}
export function cleanScores(raw) {
  const out = {};
  for (const [id, n] of Object.entries(raw && typeof raw === 'object' ? raw : {})) {
    if (ARTICLE_ID.test(id) && Number.isInteger(n) && n >= 0 && n <= 10) out[id] = n;
  }
  return out;
}

const saved = read(KEY);
const data = { owner: saved.owner ?? null, words: cleanWords(saved.words), scores: cleanScores(saved.scores) };
const listeners = new Set();

// changes 只包含「這台裝置造成的變動」，同步模組只需上傳這些；來自雲端的變動傳 null。
function commit(changes) {
  const ok = write(KEY, data);
  listeners.forEach((fn) => fn(changes));
  return ok;
}

export const store = {
  onChange(fn) { listeners.add(fn); },
  get owner() { return data.owner; },
  snapshot: () => ({ words: data.words, scores: data.scores }),

  has: (key) => Boolean(data.words[key] && !data.words[key].del),
  list: () => Object.entries(data.words).filter(([, e]) => !e.del).map(([key, e]) => ({ key, ...e })),
  add(key, { word, pos, zh, ipa }) {
    const now = Date.now();
    data.words[key] = { word, pos, zh, ipa: ipa ?? '', added: now, t: now, del: false };
    return commit({ words: { [key]: data.words[key] } });
  },
  remove(key) {
    data.words[key] = { t: Date.now(), del: true };
    return commit({ words: { [key]: data.words[key] } });
  },

  best: (id) => data.scores[id],
  setScore(id, score) {
    if (score <= (data.scores[id] ?? -1)) return;
    data.scores[id] = score;
    commit({ scores: { [id]: score } });
  },

  // 匯入備份：已在單字本裡的字不動，回傳新增數量。
  importWords(raw) {
    const now = Date.now();
    const added = {};
    for (const [key, e] of Object.entries(cleanWords(raw))) {
      if (!e.del && !store.has(key)) added[key] = data.words[key] = { ...e, t: now };
    }
    const n = Object.keys(added).length;
    if (n) commit({ words: added });
    return n;
  },

  // 合併雲端資料，回傳「本機較新、需要上傳」的部分。
  merge(remote) {
    const words = cleanWords(remote?.words);
    const scores = cleanScores(remote?.scores);
    const push = { words: {}, scores: {} };
    let changed = false;
    for (const key of new Set([...Object.keys(words), ...Object.keys(data.words)])) {
      const mine = data.words[key];
      const theirs = words[key];
      if (!mine || (theirs && theirs.t > mine.t)) { data.words[key] = theirs; changed = true; }
      else if (!theirs || mine.t > theirs.t) push.words[key] = mine;
    }
    for (const id of new Set([...Object.keys(scores), ...Object.keys(data.scores)])) {
      const mine = data.scores[id] ?? -1;
      const theirs = scores[id] ?? -1;
      if (theirs > mine) { data.scores[id] = theirs; changed = true; }
      else if (mine > theirs) push.scores[id] = mine;
    }
    if (changed) commit(null);
    return push;
  },

  // 換了帳號就先清空本機資料，避免把別人的單字併進來。
  claim(uid) {
    if (data.owner && data.owner !== uid) { data.words = {}; data.scores = {}; }
    if (data.owner !== uid) { data.owner = uid; commit(null); }
  },
  clear() {
    Object.assign(data, { owner: null, words: {}, scores: {} });
    commit(null);
  },
};

export const prefs = {
  get: () => read(PREFS),
  set(patch) { write(PREFS, { ...read(PREFS), ...patch }); },
};
