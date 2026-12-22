// 原稿欄の純粋関数の試験：色分けの字句、たためる範囲、対応する箇所
const {ok, finish} = require('./helpers');
(async () => {
  const {lex, START, foldables, pairs} = await import('../js/source.js'), {TEMPLATES, build} = await import('../js/templates.js');
  const run = t => { let st = START; const out = []; for (const l of t.split('\n')) { const [k, s] = lex(l, st); out.push(k); st = s; } return [out, st]; }, cls = (t, s) => run(t)[0].flat().filter(k => k[1].includes(s)).map(k => k[0]).join();
  ok(Object.keys(TEMPLATES).every(k => { const t = build(k, 'lualatex', 'あ%$'); const [o, st] = run(t); return o.map(l => l.map(x => x[1]).join('')).join('\n') === t && !st.d && !st.b && !st.m && !st.v; }), 'つなぐと元に戻り、最後に閉じている');
  ok(cls('a % $b{\nc', 'c') === '' && cls('a % $b{', '%') === 'com', 'コメント'); ok(cls('\\%x', '\\%') === 'cmd', '\\% はコメントではない');
  ok(cls('$a\nb$ c', 'b') === 'math' && cls('$a$ c', ' c') === '', '数式は行をまたぐ'); ok(cls('$a\n\nc', 'c') === '', '閉じ忘れの $ は段落で止まる');
  ok(cls('\\begin{verbatim}\n$%\\x\n\\end{verbatim}\n\\x', '$%') === 'verb', 'verbatim');
  const n = run('\\begin{a}\n\\begin{b}\n\\end{b}\n\\end{a}')[0].map(l => l[0][0]); ok(n[0] === n[3] && n[1] === n[2] && n[0] !== n[1], '始めと終わりが同じ色 ' + n);
  const bits = ['\\begin{', 'align', 'verbatim', '}', '{', '$', '$$', '\\[', '\\)', '\\', '\n', '\n\n', '%', '\\end{', '\\section{', '\\label{a}', '\\cite[x]{a,b}', 'あ', '\\verb|', ']', ' '];
  let seed = 3, bad = 0; const rnd = k => Math.floor((seed = seed * 1103515245 + 12345 & 0x7fffffff) / 0x7fffffff * k) % k;
  for (let i = 0; i < 3000; i++) { let t = ''; for (let k = 0; k < 25; k++) t += bits[rnd(bits.length)]; try { if (run(t)[0].map(l => l.map(x => x[1]).join('')).join('\n') !== t) throw 'text'; const p = rnd(t.length); for (const f of foldables(t)) if (!(f.a < f.b && (t[f.a] === '\n') && (f.b === t.length || t[f.b] === '\n'))) throw 'fold'; for (const r of pairs(t, p)) if (!(r.a < r.b && r.b <= t.length)) throw 'pair'; } catch (e) { if (!bad++) console.log(JSON.stringify(t), e); } }
  ok(!bad, '壊れた入力3000通りで文字を失わず例外なし ' + bad);
  const t = build('book', 'lualatex', '本'), f = foldables(t), hid = k => { const x = f.find(x => x.title === k); return t.slice(x.a, x.b); };
  ok(hid('問題').includes('\\section{用語}') && !hid('問題').includes('\\chapter{議論}'), '章は中の節ごとたたむ'); ok(!hid('結論').includes('\\appendix') && !hid('補足').includes('\\backmatter') && !f.some(x => t.slice(x.a, x.b).includes('\\begin{document}')) && !f.some(x => t.slice(x.a, x.b).includes('\\end{document}')), '付録の区切りと文書の始めと終わりは隠さない'); ok(hid('プリアンブル').includes('usepackage'), 'プリアンブル');
  ok(foldables('\\begin{document}\n\\begin{verbatim}\n\\section{x}\n\\end{verbatim}\n% \\section{y}\n\\section{z}\na\n\\end{document}').map(x => x.title).join() === 'z', 'verbatim とコメントの中は見出しではない');
  const P = (s, k = 'key') => { const p = s.indexOf('|'), u = s.replace('|', ''); return pairs(u, p).filter(r => r.kind === k).map(r => r.a + ':' + u.slice(r.a, r.b)).join(' '); };
  ok(P('\\label{a:1} \\ref{a|:1} \\ref{b} \\eqref{a:1}') === '7:a:1 17:a:1 37:a:1', '同じ名前の参照'); ok(P('\\bibitem{b} \\cite{a, |b} \\ref{b}') === '9:b 21:b', '文献は引用とだけ対応 ' + P('\\bibitem{b} \\cite{a, |b} \\ref{b}'));
  ok(P('\\begin{q}\\begin{q}|\\end{q}x\\end{q}', 'env') === '9:\\begin{q} 18:\\end{q}', '入れ子の環境'); ok(P('\\begin{q}\\emph{a}x|x\\end{q}', 'around') === '0:\\begin{q} 19:\\end{q}', 'いまいる環境'); ok(P('\\a{b{c}\\}}|', 'br') === '2:{ 9:}', '波括弧 ' + P('\\a{b{c}\\}}|', 'br')); ok(P('$a$ b $|c$', 'br') === '6:$ 8:$', '$ の組'); ok(P('\\a{b|', 'bad') === '' && P('\\a{|b', 'bad') === '2:{', '相手のない括弧');
  finish();
})();
