// 網頁與建置腳本共用：把文字切成「單字」與「其他」片段。
const WORD = /\b[ap]\.m\.|(?<!\d)\p{Script=Latin}+(?:['’]\p{Script=Latin}+)*/gu;

export function tokenize(text) {
  const out = [];
  let last = 0;
  for (const m of text.matchAll(WORD)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ text: m[0], word: wordKey(m[0]) });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

// 查字典用的鍵：小寫、統一撇號、去掉所有格 's。US（美國）要和 us（我們）分開。
export function wordKey(word) {
  if (word === 'US') return 'usa';
  return word.toLowerCase().replaceAll('’', "'").replace(/'s$/, '');
}
