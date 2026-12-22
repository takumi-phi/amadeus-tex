// 新規文書のひな形。どれも LuaLaTeX／upLaTeX でそのまま組めることを tests/compile.js で確かめる
export const ENGINES = {lualatex: 'LuaLaTeX', uplatex: 'upLaTeX + dvipdfmx'};

const preamble = (engine, title, extra = '', book = false) => (engine === 'uplatex'
  ? `% upLaTeX + dvipdfmx で組む
\\documentclass[uplatex,dvipdfmx,a4paper,11pt${book ? ',oneside,openany' : ''}]{${book ? 'jsbook' : 'jsarticle'}}
`
  : `% LuaLaTeX で組む
\\documentclass[a4paper,11pt${book ? ',oneside,openany' : ''}]{${book ? 'ltjsbook' : 'ltjsarticle'}}
`) + `\\usepackage{amsmath,amssymb,amsthm}
\\usepackage{graphicx}
\\usepackage{booktabs}
\\usepackage{enumitem}
\\usepackage{pxrubrica}
\\usepackage[hidelinks]{hyperref}
${engine === 'uplatex' ? '\\usepackage{pxjahyper}\n' : ''}
\\theoremstyle{definition}
\\newtheorem{definition}{定義}[${book ? 'chapter' : 'section'}]
\\newtheorem{axiom}[definition]{公理}
\\newtheorem{proposition}[definition]{命題}
\\newtheorem{lemma}[definition]{補題}
\\newtheorem{theorem}[definition]{定理}
\\newtheorem{corollary}[definition]{系}
\\newtheorem{remark}[definition]{注意}
\\renewcommand{\\proofname}{証明}
${extra}
\\title{${title}}
\\author{著者名}
\\date{\\today}
`;
const BIB = `
\\begin{thebibliography}{99}
  \\bibitem{sample} 著者名『書名』出版社、2026年。
\\end{thebibliography}
`;

export const TEMPLATES = {
  paper: {name: 'PAPER', desc: '哲学論文（問題提起から結論まで）', body: (e, t) => preamble(e, t) + `
\\begin{document}
\\maketitle

\\begin{abstract}
  ここに要旨を書く。
\\end{abstract}

\\section{問題提起}\\label{sec:problem}
この論文が答える問いを書く。先行する議論は\\cite[12頁]{sample}を参照する。

\\section{基本の立場}
\\begin{definition}[用語]\\label{def:term}
  議論の出発点になる用語を定義する。
\\end{definition}

\\begin{axiom}\\label{ax:first}
  証明なしに認める前提を書く。
\\end{axiom}

\\section{論点}
\\begin{proposition}\\label{prop:main}
  中心となる主張を書く。
\\end{proposition}
\\begin{proof}
  定義\\ref{def:term}と公理\\ref{ax:first}から導く。
\\end{proof}

\\section{想定反論と応答}
\\paragraph{反論}
命題\\ref{prop:main}に対する、もっとも強い反論を書く。
\\paragraph{応答}
その反論への応答を書く。

\\section{展望}

\\section{結論}
第\\ref{sec:problem}節の問いへの答えを書く。
${BIB}
\\end{document}
`},
  abstract: {name: 'ABSTRACT', desc: '学会発表の要旨（1枚）', body: (e, t) => preamble(e, t, '\\pagestyle{empty}\n') + `
\\begin{document}
\\maketitle
\\thispagestyle{empty}

\\paragraph{問い}
発表で答える問いを一文で書く。

\\paragraph{主張}
発表の結論を一文で書く。

\\paragraph{論証の筋道}
\\begin{enumerate}[label=(P\\arabic*)]
  \\item\\label{p:1} 第一の前提。
  \\item\\label{p:2} 第二の前提。
\\end{enumerate}
\\ref{p:1}と\\ref{p:2}から主張を導く\\cite{sample}。
${BIB}
\\end{document}
`},
  logic: {name: 'LOGIC NOTE', desc: '定義・定理・証明と数式のノート', body: (e, t) => preamble(e, t, '\\numberwithin{equation}{section}\n\\newcommand{\\Nec}{\\Box}\n\\newcommand{\\Pos}{\\Diamond}\n') + `
\\begin{document}
\\maketitle
\\tableofcontents

\\section{言語と意味論}
\\begin{definition}[フレーム]\\label{def:frame}
  集合$W \\neq \\varnothing$と二項関係$R \\subseteq W \\times W$の組$\\mathcal{F} = (W, R)$をフレームと呼ぶ。
\\end{definition}

真理条件を次のように定める。
\\begin{align}
  \\mathcal{M}, w \\models \\Nec\\varphi &\\iff \\forall v\\,(wRv \\to \\mathcal{M}, v \\models \\varphi) \\label{eq:nec}\\\\
  \\mathcal{M}, w \\models \\Pos\\varphi &\\iff \\exists v\\,(wRv \\land \\mathcal{M}, v \\models \\varphi) \\label{eq:pos}
\\end{align}

\\section{対応}
\\begin{theorem}\\label{thm:T}
  $\\mathcal{F} \\models \\Nec p \\to p$となるのは、$R$が反射的であるとき、かつそのときに限る。
\\end{theorem}
\\begin{proof}
  $R$が反射的なら$wRw$なので、\\eqref{eq:nec}から$w \\models \\Nec p$のとき$w \\models p$が成り立つ。
  逆に$wRw$でない$w$があれば、$V(p) = W \\setminus \\{w\\}$と置くと反例になる。
\\end{proof}

\\begin{table}[htbp]
  \\centering
  \\caption{公理とフレームの性質}\\label{tab:frame}
  \\begin{tabular}{lll}
    \\toprule
    名称 & 公理 & 性質 \\\\
    \\midrule
    T & $\\Nec p \\to p$ & 反射的 \\\\
    4 & $\\Nec p \\to \\Nec\\Nec p$ & 推移的 \\\\
    B & $p \\to \\Nec\\Pos p$ & 対称的 \\\\
    \\bottomrule
  \\end{tabular}
\\end{table}

\\end{document}
`},
  book: {name: 'BOOK', desc: '本・学位論文（章ごとに分ける）', body: (e, t) => preamble(e, t, '', true) + `
\\begin{document}
\\frontmatter
\\maketitle

\\chapter{はじめに}
この本が答える問いと、章の並びを書く。

\\tableofcontents

\\mainmatter
\\chapter{問題}\\label{chap:problem}
\\section{背景}
先行研究の立場をまとめる\\cite{sample}。

\\section{用語}
\\begin{definition}[用語]\\label{def:term}
  定義をここに書く。
\\end{definition}

\\chapter{議論}\\label{chap:argument}
\\ref{chap:problem}章の定義\\ref{def:term}を使う。

\\section{主張}
\\begin{proposition}\\label{prop:main}
  主な主張をここに書く。
\\end{proposition}
\\begin{proof}
  論証をここに書く。
\\end{proof}

\\section{反論への応答}
想定される反論と、それへの答えを書く。

\\chapter{結論}
\\ref{chap:argument}章の結果をまとめる。

\\appendix
\\chapter{補足}
本文に入れない資料を置く。

\\backmatter${BIB}
\\end{document}
`},
  blank: {name: 'BLANK', desc: 'プリアンブルだけの白紙', body: (e, t) => preamble(e, t) + `
\\begin{document}
\\maketitle

\\section{はじめに}


\\end{document}
`},
};
// 題名に含まれる TeX の特殊文字を逃がす
export const escapeTex = s => s.replace(/[\\{}$&#%_^~]/g, c => ({'\\': '\\textbackslash{}', '^': '\\textasciicircum{}', '~': '\\textasciitilde{}'}[c] || '\\' + c));
export const build = (kind, engine, title) => TEMPLATES[kind].body(engine, escapeTex(title));
