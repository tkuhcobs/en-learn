import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tokenize, wordKey } from '../js/words.js';
import { loadLexicon } from '../scripts/lexicon.mjs';
import { checkArticle } from '../scripts/build.mjs';

const memory = new Map();
globalThis.localStorage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) };
const { store, cleanWords } = await import('../js/store.js');

const lexicon = loadLexicon(new URL('../content/lexicon.txt', import.meta.url));
const word = (t, extra = {}) => ({ word: 'test', pos: 'n.', zh: '測試', ipa: '', added: 1, t, del: false, ...extra });

test('切字：所有格、縮寫、年代與非英文字母', () => {
  const words = (s) => tokenize(s).filter((t) => t.word).map((t) => t.word);
  assert.deepEqual(words("NASA’s test at 3:00 p.m. in the 1930s"), ['nasa', 'test', 'at', 'p.m.', 'in', 'the']);
  assert.deepEqual(words('Türkiye 的 US and us'), ['türkiye', 'usa', 'and', 'us']);
  assert.equal(tokenize('A, b!').map((t) => t.text).join(''), 'A, b!');
  assert.equal(wordKey("adults'"), "adults'");
});

test('變化形對應回原形', () => {
  assert.deepEqual(lexicon.errors, []);
  const pairs = { companies: 'company', found: 'find', stopped: 'stop', looked: 'look', busiest: 'busy', making: 'make', dying: 'die', studies: 'study' };
  for (const [form, lemma] of Object.entries(pairs)) assert.equal(lexicon.lookup(form), lemma, form);
});

test('內容檢查會擋下壞掉的文章', () => {
  const dir = new URL('../content/2026-12-24/', import.meta.url);
  const good = () => JSON.parse(fs.readFileSync(new URL('beginner-health.json', dir), 'utf8'));
  assert.deepEqual(checkArticle(good(), lexicon).errors, []);
  const breaks = [
    (a) => a.questions.pop(), (a) => { a.paragraphs[1].zh = ''; }, (a) => { a.questions[2].answer = 4; },
    (a) => { a.questions[0].notes.pop(); }, (a) => { a.paragraphs[0].en += ' Zyzzyva.'; }, (a) => { a.source.url = 'x'; },
    (a) => { a.questions.forEach((q) => { q.answer = 1; }); }, (a) => { delete a.senses.poor; },
  ];
  for (const fn of breaks) { const a = good(); fn(a); assert.notEqual(checkArticle(a, lexicon).errors.length, 0, String(fn)); }
});

test('合併：較新的贏、刪除能同步、最高分取大', () => {
  store.clear();
  store.add('mine', word(1, { word: 'mine' }));
  const push = store.merge({ words: { test: word(5), mine: word(1) }, scores: { '2026-12-24/beginner-health': 7 } });
  assert.ok(store.has('test'));
  assert.deepEqual(Object.keys(push.words), ['mine']);
  store.merge({ words: { test: { t: 9, del: true } } });
  assert.ok(!store.has('test'));
  assert.equal(store.best('2026-12-24/beginner-health'), 7);
  store.setScore('2026-12-24/beginner-health', 3);
  assert.equal(store.best('2026-12-24/beginner-health'), 7);
});

test('換帳號不會混到前一個人的單字', () => {
  store.clear();
  store.add('guest', word(1));
  store.claim('a');
  assert.ok(store.has('guest'));
  store.claim('b');
  assert.ok(!store.has('guest'));
});

test('匯入時丟掉格式不對的資料', () => {
  const ok = cleanWords({ good: word(1), '<img>': word(1), bad: { t: 'x' }, empty: word(1, { zh: '' }) });
  assert.deepEqual(Object.keys(ok), ['good']);
});
