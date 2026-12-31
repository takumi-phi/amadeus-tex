// 構文解析の単体試験（ブラウザ不要）
const {ok, finish} = require('./helpers');
(async () => {
  const {parse, plain, maskComments, maskVerbatim, verbSpan, splitTop} = await import('../js/tex.js');
  const {TEMPLATES, ENGINES, build} = await import('../js/templates.js');
  const wrap = (b, pre = '') => '\\documentclass{article}\n\\usepackage{amsmath,amssymb,amsthm,enumitem,booktabs,graphicx,hyperref}\n' + pre + '\\begin{document}\n' + b + '\n\\end{document}\n';
  const P = (b, pre) => parse(wrap(b, pre)), errs = d => d.diags.filter(x => x.sev === 'error'), L = (d, k) => d.labels.get(k)?.num;
  const has = (d, re, line) => d.diags.some(x => re.test(x.msg) && (line === undefined || x.line === line));

  for (const k in TEMPLATES) for (const e in ENGINES) { const d = parse(build(k, e, '100%の_差異 & {論}')); ok(d.diags.filter(x => x.sev !== 'info').length === 0, 'ひな形に誤り・注意がない ' + k + '/' + e + ' ' + JSON.stringify(d.diags)); ok(plain(d.meta.title) === '100%の_差異 & {論}', '題名の特殊文字 ' + k); }

  let d = P('あ%注\nい\n\n% だけの行\nう\nえ');
  ok(plain(d.nodes).replace(/^\s+|\s+$/g, '') === 'あいうえ', 'コメントと和文の改行に空白が入らない ' + JSON.stringify(plain(d.nodes)));
  ok(plain(P('one\ntwo').nodes).trim() === 'one two', '欧文の改行は空白');
  ok(plain(P("caf\\'e \\\"uber \\c{c}a na\\\"{\\i}ve \\ss{}").nodes).trim() === 'café über ça naïve ß', 'アクセント');
  ok(maskComments('a\\%b%c\nd').length === 'a\\%b%c\nd'.length, 'コメントを除いても位置が変わらない');
  ok(plain(P('\\verb|50% $x|後').nodes).trim() === '50% $x後', '\\verb の中の % と $');
  const literal = '\\verb*|\\href{x}{y}%$|\\begin{verbatim}\n\\href{x}{y}%$\n\\end{verbatim}\n\\href{real}{link}', masked = maskVerbatim(literal);
  ok(masked.length === literal.length && masked.split('\n').length === literal.split('\n').length, '逐語部分を伏せても長さと行数は変わらない');
  ok(masked.includes('\\verb*|') && masked.includes('\\end{verbatim}') && masked.endsWith('\\href{real}{link}') && !masked.includes('\\href{x}{y}'), '逐語部分だけを伏せて命令として数えない');
  const unterminated = '\\begin{verbatim}\n\\href{x}{y}';
  ok(!maskVerbatim(unterminated).includes('\\href') && verbSpan('\\verb|open\n\\href{x}{y}', 0) === null, '閉じていない逐語部分は末尾まで扱い、次行の命令を隠さない');
  ok(splitTop('a & {b & c} & \\begin{x}d & e\\end{x}', 'cell').length === 3, 'セルの区切りは入れ子を見ない');
  ok(splitTop('&a&&', 'cell').join('|') === '|a||' && splitTop('a\\&b&c', 'cell').join('|') === 'a\\&b|c', '空セルとエスケープされた区切りを保つ');
  ok(splitTop('a\\\\[2pt]b\\begin{x}c\\\\d\\end{x}\\\\* [1pt]e', 'row').join('|') === 'a|b\\begin{x}c\\\\d\\end{x}|e', '行区切りは間隔指定を読み飛ばし、入れ子環境内では分けない');

  // 章のあるクラス
  const B = (b, cls = 'ltjsbook') => parse('\\documentclass{' + cls + '}\\begin{document}\n' + b + '\n\\end{document}');
  d = B('\\part{前}\n\\chapter{一}\\label{c}\\footnote{a}\n\\section{甲}\n\\chapter{二}\\footnote{b}\n\\appendix\n\\chapter{補}\\label{a}');
  ok(d.outline.map(o => o.num).join() === '第I部,第1章,1.1,第2章,付録A' && L(d, 'c') === '1' && L(d, 'a') === 'A', '章・部・付録の見出しと参照 ' + d.outline.map(o => o.num)); ok(d.fnNo.join() === '1,1', '脚注の番号は章ごと');
  ok(B('\\chapter{A}', 'book').outline[0].num === 'Chapter 1', '欧文クラスの章'); ok(has(P('\\chapter{a}'), /chapter は article では使えない/), '章のないクラスで \\chapter');

  // スライド
  const S = (b, o = 'aspectratio=169,notheorems') => parse('\\documentclass[' + o + ']{beamer}\n\\definecolor{x}{HTML}{112233}\\setbeamercolor{normal text}{fg=x,bg=red!50}\n\\begin{document}\n' + b + '\n\\end{document}');
  d = S('\\section{甲}\n\\begin{frame}<1->[t]{題\\alert<2>{名}}\\only<1>{あ}\\pause\\begin{itemize}\\item<2-> い\\end{itemize}\\end{frame}\n\\begin{frame}\\frametitle{後}\\footnote{注}\\begin{block}<2>{囲み}う\\end{block}\\end{frame}');
  ok(!d.diags.length, 'スライドの命令に誤り・注意がない ' + JSON.stringify(d.diags)); ok(d.outline.map(o => (o.slide || o.num) + o.text).join() === '1甲,1題名,2後', 'スライドの見出しと枚数 ' + JSON.stringify(d.outline.map(o => o.text))); ok(d.scheme['normal text/fg'] === '#112233' && !d.scheme['normal text/bg'], '色は確かなものだけ取る'); ok(!/[<>]/.test(plain(d.nodes)), '段階表示の指定が本文に出ない ' + plain(d.nodes));
  ok(!errs(S('\\begin{frame}\\begin{theorem}a\\end{theorem}\\end{frame}', '')).length && has(S('\\begin{frame}\\begin{theorem}a\\end{theorem}\\end{frame}'), /theorem は定義が見つからない/), 'beamer が用意する定理環境'); ok(has(S('\\begin{frame}{a}'), /begin\{frame\} が閉じられていない/), '閉じていないスライド');

  // 誤りの行番号
  const line = n => 4 + n - 1; // 本文1行目の行番号（前置きなしのとき）
  ok(has(P('a\n$x'), /\$ が閉じられていない/, line(2)), '閉じていない $');
  ok(has(P('a\n\\begin{quote}\nb'), /begin\{quote\} が閉じられていない/, line(2)), '閉じていない環境');
  ok(has(P('\\begin{quote}\\begin{center}a\\end{quote}'), /center.*前に閉じられていない/), '環境の交差');
  ok(has(P('a\\end{quote}'), /対応する \\begin がない/), '余った \\end');
  ok(has(P('\\textbf{a'), /波括弧/), '閉じていない波括弧');
  ok(has(P('a } b'), /対応する \{ がない/), '余った }');
  ok(has(P('a_b'), /本文中の _/), '本文の _');
  ok(has(P('\\ref{no}'), /label\{no\} がない/), '参照先がない');
  ok(has(P('\\cite{no}'), /bibitem\{no\} がない/), '文献がない');
  // パッケージの点検（RD-20261222-006）：逐語部分は数えない、\href と \url の必要条件は別
  const R = (pre, b) => parse('\\documentclass{article}\n' + pre + '\\begin{document}\n' + b + '\n\\end{document}\n'), pk = (d, re) => d.diags.some(x => x.sev === 'error' && re.test(x.msg));
  ok(!pk(R('', '\\verb|\\href| と \\verb+\\mathbb+ は例'), /usepackage/), '\\verb の中の命令はパッケージ不足にしない');
  ok(!pk(R('', '\\begin{verbatim}\n\\href{a}{b} \\begin{align}\n\\end{verbatim}'), /usepackage/), 'verbatim の中の命令はパッケージ不足にしない');
  ok(pk(R('', '\\verb|x| \\href{http://a}{b}'), /hyperref\} が必要/), '\\verb の外の \\href は点検する');
  ok(pk(R('\\usepackage{url}\n', '\\href{http://a}{b}'), /hyperref\} が必要/), 'url だけで \\href を使うと hyperref 不足');
  ok(!pk(R('\\usepackage{url}\n', '\\url{http://a}'), /usepackage/), 'url だけで \\url は不足なし');
  ok(!pk(R('\\usepackage{hyperref}\n', '\\href{http://a}{b} \\url{c}'), /usepackage/), 'hyperref があれば \\href・\\url とも不足なし');
  ok(pk(R('', '\\url{c}'), /url\} が必要/), '何も読み込まずに \\url');
  // たきな独立レビュー（2026-12-24）の再現3例
  ok(!pk(R('', '\\verb |\\href|'), /usepackage|verb が閉じられていない/), '\\verb の後に空白があっても逐語として扱う');
  ok(!pk(R('', '\\begin {verbatim}\n\\href{x}{y}\n\\end{verbatim}'), /usepackage/), '\\begin の後に空白がある verbatim も点検から除く');
  d = R('', '\\verb|unfinished\n\\href{x}{y}\n\\verb|example|');
  ok(pk(d, /verb が閉じられていない/) && pk(d, /hyperref\} が必要/), '閉じていない \\verb は次の行の命令を隠さない ' + JSON.stringify(d.diags));
  ok(plain(R('', '\\verb |a%b|').nodes).trim() === 'a%b', '\\verb の後の空白は区切りにしない');
  ok(has(P('\\label{a}'), /対象になる番号/), '番号のない \\label');
  ok(has(P('\\section{a}\\label{a}\\section{b}\\label{a}'), /重複/), '\\label の重複');
  ok(has(P('\\begin{align}a\n\n&=b\\end{align}'), /空行/), '数式の中の空行');
  ok(has(P('\\begin{tabular}{l}a&b\\end{tabular}'), /列が多すぎる/), '表の列数');
  ok(has(P('\\begin{itemize}\\end{itemize}'), /\\item がない/), '空の箇条書き');
  ok(has(parse('\\documentclass{article}\\begin{document}$\\mathbb{N}$\\end{document}'), /amssymb/), 'パッケージの読み忘れ');
  ok(has(parse('a'), /begin\{document\} がない/), '\\begin{document} がない');
  ok(has(P('\\newcommand{\\emph}[1]{#1}'), /すでに定義/), '既存命令の再定義');
  ok(!errs(P('\\begin{itemize}\\item a\\begin{itemize}\\item b\\end{itemize}\\item[x] c\\end{itemize}')).length, '入れ子の箇条書き');

  // マクロ
  d = P('\\D{あ}\\E x', '\\newcommand{\\D}[2][い]{#1#2}\n\\newcommand{\\E}{う}\n');
  ok(plain(d.nodes).trim() === 'いあうx', '引数・省略時引数つきのマクロ ' + plain(d.nodes));
  const t0 = Date.now(); d = P('\\A', '\\newcommand{\\A}{\\A\\A}\n');
  ok(has(d, /自分自身/) && Date.now() - t0 < 2000, '自分を呼び続けるマクロで止まらない');

  // 乱暴な入力で例外・無限ループにならない
  const bits = ['\\begin{', 'itemize', '}', '{', '$', '$$', '\\[', '\\item', '\\', '\n\n', '%', '&', '\\\\', '\\end{', 'align', 'tabular', '[', ']', '\\section', '\\label{a}', '\\ref', '\\bibitem', 'あ', '\\verb', '|', '\\newcommand', '#1', '\\bf', '\\multicolumn', '~', '\\caption', 'thebibliography', '\\footnote'];
  let seed = 7, bad = 0; const rnd = () => (seed = seed * 1103515245 + 12345 & 0x7fffffff) / 0x7fffffff; const t1 = Date.now();
  for (let i = 0; i < 4000; i++) { let s = ''; for (let k = 0; k < 30; k++) s += bits[Math.floor(rnd() * bits.length)]; try { P(s); parse(s); } catch (e) { if (!bad++) console.log(JSON.stringify(s), e.stack.slice(0, 400)); } }
  ok(!bad, '壊れた入力4000通りで例外なし（' + bad + '件）'); ok(Date.now() - t1 < 30000, '壊れた入力で止まらない ' + (Date.now() - t1) + 'ms');
  const big = '\\section{節}\n' + '本文$x^2$と\\emph{強調}。\n\n'.repeat(20000), t2 = Date.now(); P(big); ok(Date.now() - t2 < 3000, '約50万字の解析 ' + (Date.now() - t2) + 'ms');
  finish();
})();
