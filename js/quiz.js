// 10 題測驗：全部作答後一次送出，顯示分數與逐題解析。
import { store } from './store.js';
import { h, clickable, wordGroup } from './ui.js';

const PARTS = {
  vocab: '單字與文法（第 1–4 題）',
  cloze: '段落填空（第 5–6 題）',
  reading: '閱讀理解（第 7–10 題）',
};

export function renderQuiz(article) {
  const root = h('section', { class: 'quiz', id: 'quiz' });
  const words = (text) => clickable(article, text);

  function draw() {
    const picked = Array(10).fill(null);
    const items = [];
    const nodes = [];
    article.questions.forEach((q, i) => {
      if (q.type !== article.questions[i - 1]?.type) {
        nodes.push(h('h3', {}, PARTS[q.type]));
        if (q.type === 'cloze') nodes.push(wordGroup(h('div', { class: 'passage' }, words(article.cloze))));
      }
      const opts = q.options.map((text, n) => {
        const input = h('input', { type: 'radio', name: `q${i}`, value: n, onchange: () => { picked[i] = n; item.classList.remove('unanswered'); warn.textContent = ''; } });
        return h('li', { class: 'opt' }, h('label', {}, input, h('span', { class: 'letter' }, 'ABCD'[n]), h('span', {}, words(text))));
      });
      const item = wordGroup(h('fieldset', { class: 'q' },
        h('legend', {}, h('span', { class: 'num' }, `${i + 1}.`), words(q.q)),
        h('ol', { class: 'opts' }, opts)));
      items.push({ q, item, opts });
      nodes.push(item);
    });

    const warn = h('span', { class: 'warn', role: 'alert' });
    const submit = h('div', { class: 'submit' }, h('button', { type: 'button', class: 'btn', onclick: grade }, '送出答案'), warn);

    function grade() {
      const left = items.filter((_, i) => picked[i] === null);
      if (left.length) {
        left.forEach(({ item }) => item.classList.add('unanswered'));
        warn.textContent = `還有 ${left.length} 題沒作答`;
        left[0].item.scrollIntoView({ block: 'start' });
        left[0].item.querySelector('input').focus({ preventScroll: true });
        return;
      }
      const score = items.filter(({ q }, i) => picked[i] === q.answer).length;
      store.setScore(article.id, score);
      items.forEach(({ q, item, opts }, i) => {
        const right = picked[i] === q.answer;
        item.classList.add('done');
        opts.forEach((li, n) => {
          li.querySelector('input').disabled = true;
          if (n === q.answer) li.classList.add('right');
          else if (n === picked[i]) li.classList.add('wrong');
          li.append(h('p', { class: 'note' }, words(q.notes[n])));
        });
        item.append(
          h('p', { class: right ? 'verdict ok' : 'verdict no' }, right ? '答對了' : `答錯了，正確答案是 ${'ABCD'[q.answer]}，你選了 ${'ABCD'[picked[i]]}`),
          h('p', { class: 'explain' }, words(q.explain)));
      });
      const result = h('div', { class: 'result', tabindex: '-1' },
        h('p', {}, h('b', {}, `${score} / 10`)),
        h('p', {}, `這篇的最高分是 ${store.best(article.id)} 分。往下看每題解析。`));
      heading.after(result);
      submit.replaceChildren(h('button', { type: 'button', class: 'btn quiet', onclick: retry }, '重做一次'));
      result.scrollIntoView({ block: 'start' });
      result.focus({ preventScroll: true });
    }

    const heading = h('h2', {}, '閱讀測驗');
    root.replaceChildren(heading,
      h('p', { class: 'hint' }, '共 10 題，全部作答後一次送出。點選項左邊的字母作答，點英文單字可查釋義。'),
      ...nodes, submit);
  }
  function retry() {
    draw();
    root.scrollIntoView({ block: 'start' });
  }
  draw();
  return root;
}
