// 讀取 content/lexicon.txt，並把每個字的變化形（複數、過去式、比較級…）對應回原形。
import fs from 'node:fs';
import { dictionary as cmu } from 'cmu-pronouncing-dictionary';
import { wordKey } from '../js/words.js';

const VOWEL_CONS = /(^|[^aeiou])[aeiou][bcdfghjklmnpqrstvz]$/;

function inflect(lemma, pos) {
  const forms = [];
  const tags = pos.split('/').map((p) => p.trim());
  const s = /(s|x|z|ch|sh)$/.test(lemma) ? lemma + 'es'
    : /[^aeiou]y$/.test(lemma) ? lemma.slice(0, -1) + 'ies' : lemma + 's';
  // 單音節且「子音＋母音＋子音」結尾才重複字尾；其他雙寫情況請寫在變化形欄位。
  const double = VOWEL_CONS.test(lemma) && lemma.match(/[aeiouy]+/g)?.length === 1 ? lemma + lemma.at(-1) : lemma;
  const suffix = (end) => {
    if (lemma.endsWith('e')) return lemma + end.replace(/^e/, '');
    if (/[^aeiou]y$/.test(lemma)) return lemma.slice(0, -1) + 'i' + end;
    return double + end;
  };
  if (tags.includes('n.')) forms.push(s);
  if (tags.includes('v.')) {
    const ing = lemma.endsWith('ie') ? lemma.slice(0, -2) + 'ying'
      : lemma.endsWith('e') && !lemma.endsWith('ee') ? lemma.slice(0, -1) + 'ing'
      : lemma.endsWith('y') ? lemma + 'ing' : double + 'ing';
    forms.push(s, suffix('ed'), ing);
  }
  if (tags.includes('adj.') || tags.includes('adv.')) forms.push(suffix('er'), suffix('est'));
  return forms;
}

const IPA = {
  AA: 'ɑ', AE: 'æ', AH: 'ʌ', AO: 'ɔ', AW: 'aʊ', AY: 'aɪ', B: 'b', CH: 'tʃ', D: 'd', DH: 'ð', EH: 'ɛ', ER: 'ɝ',
  EY: 'e', F: 'f', G: 'ɡ', HH: 'h', IH: 'ɪ', IY: 'i', JH: 'dʒ', K: 'k', L: 'l', M: 'm', N: 'n', NG: 'ŋ', OW: 'o',
  OY: 'ɔɪ', P: 'p', R: 'r', S: 's', SH: 'ʃ', T: 't', TH: 'θ', UH: 'ʊ', UW: 'u', V: 'v', W: 'w', Y: 'j', Z: 'z', ZH: 'ʒ',
};
const ONSETS = new Set(('P T K B D G F V TH DH S Z SH CH JH M N L R W Y HH ' +
  'P-R P-L T-R T-W K-R K-L K-W B-R B-L D-R D-W G-R G-L G-W F-R F-L TH-R SH-R S-P S-T S-K S-M S-N S-L S-W S-F ' +
  'P-Y B-Y K-Y G-Y F-Y V-Y M-Y HH-Y S-P-R S-P-L S-T-R S-K-R S-K-W S-K-Y').split(' '));

// CMU 音素轉美式 IPA，重音符號放在該音節開頭。
export function toIpa(word) {
  const raw = cmu[word];
  if (!raw) return '';
  const phones = raw.split(' ');
  const vowels = phones.filter((p) => /\d/.test(p)).length;
  const out = phones.map((p) => {
    const base = p.replace(/\d/, '');
    if (p === 'AH0') return 'ə';
    if (p === 'ER0') return 'ɚ';
    return IPA[base];
  });
  const marks = {};
  let seenPrimary = false;
  phones.forEach((p, i) => {
    const stress = p.match(/[12]/)?.[0];
    // CMU 常把主重音後的字尾也標次重音（如 company），一般字典不標，略過。
    if (!stress || vowels === 1 || (stress === '2' && seenPrimary)) return;
    if (stress === '1') seenPrimary = true;
    let start = i;
    for (let n = 1; n <= 3 && i - n >= 0; n++) {
      if (/\d/.test(phones[i - n]) || !ONSETS.has(phones.slice(i - n, i).join('-'))) break;
      start = i - n;
    }
    marks[start] = stress === '1' ? 'ˈ' : 'ˌ';
  });
  return out.map((p, i) => (marks[i] ?? '') + p).join('');
}

// 每行：原形 | 詞性 | 釋義 | 例句 | 變化形（選填，逗號分隔） | 音標（選填）
// 變化形剛好也是另一個原形時（found = find 的過去式／「創立」），加 ! 表示優先當成變化形：found!
export function loadLexicon(file) {
  const entries = new Map();
  const formMap = new Map();
  const forced = new Map();
  const errors = [];
  fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    if (!line.trim() || line.startsWith('#')) return;
    const [lemma, pos, zh, ex, forms = '', ipa = ''] = line.split('|').map((c) => c.trim());
    const at = `lexicon.txt:${i + 1} ${lemma}`;
    if (!lemma || !pos || !zh) return errors.push(`${at}：缺少原形、詞性或釋義`);
    if (!ex && pos !== '專有名詞') errors.push(`${at}：缺少例句`);
    const key = wordKey(lemma);
    if (entries.has(key)) errors.push(`${at}：重複`);
    entries.set(key, { word: lemma, pos, zh, ex: ex ?? '', ipa: ipa || toIpa(key) });
    const listed = forms.split(',').map((f) => f.trim().toLowerCase()).filter(Boolean);
    for (const f of listed.filter((x) => x.endsWith('!'))) forced.set(f.slice(0, -1), key);
    const irregular = listed.map((f) => f.replace('!', ''));
    for (const f of [...irregular, ...inflect(key, pos)]) {
      if (!formMap.has(f) || irregular.includes(f)) formMap.set(f, key);
    }
  });
  const lookup = (form) => forced.get(form) ?? (entries.has(form) ? form : formMap.get(form));
  return { entries, lookup, errors };
}
