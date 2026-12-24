// 檢查 content/ 內的每日內容，全部合格才輸出到 data/。
//   npm run build            檢查並輸出
//   npm run missing          只列出字典缺少的字與需要補寫的句中意思
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tokenize } from '../js/words.js';
import { loadLexicon } from './lexicon.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const LEVELS = { beginner: [120, 180], intermediate: [220, 300], advanced: [350, 450] };
const TOPICS = ['health', 'tech', 'culture'];
const TYPES = ['vocab', 'vocab', 'vocab', 'vocab', 'cloze', 'cloze', 'reading', 'reading', 'reading', 'reading'];

// 介系詞、連接詞、代名詞等功能詞不強制寫句中意思。
const FUNCTION_POS = /prep\.|conj\.|pron\.|art\.|aux\./;

const filled = (v) => typeof v === 'string' && v.trim() !== '';
const wordsIn = (texts) => texts.flatMap((t) => tokenize(t)).filter((t) => t.word).map((t) => t.word);

export function checkArticle(a, lexicon) {
  const errors = [];
  const need = (ok, msg) => { if (!ok) errors.push(msg); };

  for (const k of ['title', 'titleZh', 'cloze']) need(filled(a[k]), `缺少 ${k}`);
  need(filled(a.source?.name) && filled(a.source?.date), '缺少來源名稱或日期');
  need(/^https:\/\//.test(a.source?.url ?? ''), '來源網址必須是 https');
  need(a.paragraphs?.length >= 4, '段落少於 4 段');
  need(a.paragraphs?.every((p) => filled(p.en) && filled(p.zh)), '有段落缺少英文或翻譯');
  need(a.questions?.length === 10, '題目不是 10 題');
  if (errors.length) return { errors, missing: [], senses: [] };

  const [min, max] = LEVELS[a.level];
  const count = a.paragraphs.map((p) => p.en).join(' ').split(/\s+/).length;
  need(count >= min && count <= max, `字數 ${count}，應為 ${min}–${max}`);

  a.questions.forEach((q, i) => {
    const at = `第 ${i + 1} 題`;
    need(q.type === TYPES[i], `${at}：題型應為 ${TYPES[i]}`);
    need(filled(q.q) && filled(q.explain), `${at}：缺少題目或解析`);
    need(q.options?.length === 4 && q.options.every(filled), `${at}：選項不是 4 個`);
    need(new Set(q.options).size === q.options?.length, `${at}：選項重複`);
    need(q.notes?.length === 4 && q.notes.every(filled), `${at}：選項說明不是 4 個`);
    need(Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3, `${at}：答案不在 0–3`);
    if (q.type === 'vocab') need(q.q.includes('____'), `${at}：題目沒有空格 ____`);
  });
  need(a.cloze.includes('(5)') && a.cloze.includes('(6)'), '段落填空缺少 (5) 或 (6)');
  for (const n of [0, 1, 2, 3]) {
    const times = a.questions.filter((q) => q.answer === n).length;
    need(times >= 1 && times <= 4, `答案 ${'ABCD'[n]} 出現 ${times} 次，應為 1–4 次`);
  }

  const find = (w) => a.forms?.[w] ?? lexicon.lookup(w);
  const body = wordsIn([a.title, ...a.paragraphs.map((p) => p.en)]);
  const missing = [...new Set(wordsIn(allTexts(a)).filter((w) => !lexicon.entries.has(find(w))))];
  const senses = [...new Set(body.map(find).filter(Boolean))]
    .filter((l) => {
      const e = lexicon.entries.get(l);
      return e?.zh.includes('；') && !FUNCTION_POS.test(e.pos) && !filled(a.senses?.[l]);
    });
  for (const l of Object.keys(a.senses ?? {})) need(lexicon.entries.has(l), `senses 的「${l}」不是字典裡的原形`);
  if (missing.length) errors.push(`字典缺少：${missing.join(' ')}`);
  if (senses.length) errors.push(`需要句中意思：${senses.join(' ')}`);
  return { errors, missing, senses };
}

function allTexts(a) {
  return [a.title, a.titleZh, a.source.name, a.cloze,
    ...a.paragraphs.flatMap((p) => [p.en, p.zh]),
    ...a.questions.flatMap((q) => [q.q, q.explain, ...q.options, ...q.notes])];
}

// 把這篇用到的單字全部放進文章檔，點擊時就不用再連線查詢。
export function bake(a, id, date, lexicon) {
  const dict = {};
  const forms = {};
  for (const w of new Set(wordsIn(allTexts(a)))) {
    const lemma = a.forms?.[w] ?? lexicon.lookup(w);
    if (lemma !== w) forms[w] = lemma;
    dict[lemma] = { ...lexicon.entries.get(lemma), ...(a.senses?.[lemma] && { sense: a.senses[lemma] }) };
  }
  const { senses: _s, forms: _f, ...rest } = a;
  return { id, date, ...rest, dict, forms };
}

function main() {
  const lexicon = loadLexicon(path.join(ROOT, 'content/lexicon.txt'));
  const errors = [...lexicon.errors];
  const missing = new Set();
  const output = [];
  const dates = fs.readdirSync(path.join(ROOT, 'content')).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().reverse();

  for (const date of dates) {
    const articles = [];
    for (const level of Object.keys(LEVELS)) for (const topic of TOPICS) {
      const name = `${level}-${topic}`;
      const file = path.join(ROOT, 'content', date, `${name}.json`);
      let a;
      try { a = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { errors.push(`${date}/${name}：${e.message}`); continue; }
      if (a.level !== level || a.topic !== topic) errors.push(`${date}/${name}：level 或 topic 與檔名不符`);
      const r = checkArticle(a, lexicon);
      r.missing.forEach((w) => missing.add(w));
      errors.push(...r.errors.map((e) => `${date}/${name}：${e}`));
      if (!r.errors.length) articles.push(bake(a, `${date}/${name}`, date, lexicon));
    }
    output.push({ date, articles });
  }
  if (!dates.length) errors.push('content/ 裡沒有任何日期');

  if (process.argv.includes('--missing')) {
    console.log(`字典缺少 ${missing.size} 個字：\n${[...missing].sort().join(' ')}\n`);
    console.log(errors.filter((e) => e.includes('需要句中意思')).join('\n'));
    return;
  }
  if (errors.length) {
    console.error(`內容檢查未通過，沒有輸出任何檔案：\n- ${errors.join('\n- ')}`);
    process.exit(1);
  }

  for (const { date, articles } of output) {
    fs.mkdirSync(path.join(ROOT, 'data', date), { recursive: true });
    for (const a of articles) fs.writeFileSync(path.join(ROOT, 'data', `${a.id}.json`), JSON.stringify(a));
  }
  const editions = output.map(({ date, articles }) => ({
    date,
    articles: articles.map(({ id, level, topic, title, titleZh, paragraphs }) => ({ id, level, topic, title, titleZh, lead: paragraphs[0].en })),
  }));
  fs.writeFileSync(path.join(ROOT, 'data/index.json'), JSON.stringify({ editions }));
  console.log(`完成：${output.length} 天，${output.reduce((n, o) => n + o.articles.length, 0)} 篇，字典 ${lexicon.entries.size} 字`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
