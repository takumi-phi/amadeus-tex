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
// 学会発表のスライド（beamer）。配色は css/style.css の :root と同じ。小さな文字は、投影で沈まないよう少し明るくしてある
const slides = (engine, title) => (engine === 'uplatex'
  ? `% upLaTeX + dvipdfmx で組む。段階表示（\\pause）をなくした配布用は、下の角括弧に handout を加える
\\documentclass[uplatex,dvipdfmx,aspectratio=169,12pt,t,notheorems]{beamer}
\\usepackage{bxdpx-beamer}
\\usepackage{pxjahyper}
\\renewcommand{\\kanjifamilydefault}{\\gtdefault}
`
  : `% LuaLaTeX で組む。段階表示（\\pause）をなくした配布用は、下の角括弧に handout を加える
\\documentclass[aspectratio=169,12pt,t,notheorems]{beamer}
\\usepackage{luatexja}
\\renewcommand{\\kanjifamilydefault}{\\gtdefault}
`) + `\\usepackage{amsmath,amssymb}
\\usepackage{booktabs}
\\usepackage{pxrubrica}
\\usepackage{tikz}

% 配色（Amadeus）：黒の地に、深紅の信号線
\\definecolor{amBg}{HTML}{000000}
\\definecolor{amPanel}{HTML}{15151A}
\\definecolor{amFg}{HTML}{E8E6E3}
\\definecolor{amMuted}{HTML}{9A9AA3}
\\definecolor{amLine}{HTML}{3A3A44}
\\definecolor{amRed}{HTML}{B3122E}
\\definecolor{amRedHi}{HTML}{FF5A72}
\\definecolor{amSoft}{HTML}{2A1016}
\\setbeamercolor{normal text}{fg=amFg,bg=amBg}
\\setbeamercolor{structure}{fg=amRedHi}
\\setbeamercolor{alerted text}{fg=amRedHi}
\\setbeamercolor{frametitle}{fg=amFg,bg=amBg}
\\setbeamercolor{block title}{fg=amFg,bg=amRed}
\\setbeamercolor{block body}{fg=amFg,bg=amPanel}
\\setbeamercolor{block title alerted}{fg=amRedHi,bg=amSoft}
\\setbeamercolor{block body alerted}{fg=amFg,bg=amSoft}
\\setbeamercolor{block title example}{fg=amFg,bg=amLine}
\\setbeamercolor{block body example}{fg=amFg,bg=amPanel}
\\setbeamercolor{section in toc}{fg=amFg}
\\setbeamercolor{bibliography item}{fg=amMuted}
\\setbeamercolor{bibliography entry author}{fg=amFg}
\\setbeamercolor{bibliography entry title}{fg=amFg}
\\setbeamercolor{bibliography entry location}{fg=amFg}
\\setbeamercolor{bibliography entry note}{fg=amFg}
\\setbeamercolor{caption name}{fg=amMuted}

% 形
\\usefonttheme{professionalfonts}
\\setbeamersize{text margin left=10mm,text margin right=10mm}
\\setbeamertemplate{navigation symbols}{}
\\setbeamertemplate{blocks}[default]
\\setbeamertemplate{itemize items}[square]
\\setbeamertemplate{enumerate items}[default]
\\setbeamertemplate{theorems}[numbered]
\\setbeamertemplate{caption}[numbered]
\\setbeamertemplate{bibliography item}[text]
\\setbeamertemplate{section in toc}{\\textcolor{amRedHi}{\\inserttocsectionnumber}\\quad\\inserttocsection\\par\\medskip}
\\setbeamerfont{frametitle}{size=\\Large,series=\\bfseries}
\\setbeamerfont{title}{size=\\LARGE,series=\\bfseries}
\\setbeamerfont{block title}{size=\\normalsize,series=\\bfseries}
\\setbeamertemplate{frametitle}{\\vspace{5mm}\\insertframetitle\\par\\vspace{-1mm}\\textcolor{amRed}{\\rule{14mm}{0.5mm}}\\par\\vspace{2mm}}
\\setbeamertemplate{footline}{\\hspace{10mm}{\\color{amMuted}\\scriptsize\\insertshorttitle\\hfill\\insertframenumber}\\hspace*{10mm}\\vspace{4mm}}
\\setbeamertemplate{title page}{%
  \\begin{tikzpicture}[overlay,remember picture]
    \\draw[amLine,line width=0.5pt] ([yshift=14mm]current page.west) -- ++(18mm,0) -- ++(24mm,-14mm);
    \\draw[amLine,line width=0.5pt] ([yshift=-14mm]current page.west) -- ++(18mm,0) -- ++(24mm,14mm);
    \\draw[amRed,line width=0.5mm] (current page.west) -- (current page.east);
    \\fill[amRedHi] ([xshift=42mm]current page.west) circle[radius=1.1mm];
  \\end{tikzpicture}%
  \\begin{tikzpicture}[overlay,remember picture]
    \\node[anchor=south west,inner sep=0pt,text width=104mm,align=left] at ([xshift=48mm,yshift=6mm]current page.west) {\\usebeamerfont{title}\\inserttitle\\ifx\\insertsubtitle\\empty\\else\\par\\medskip{\\normalfont\\small\\color{amMuted}\\insertsubtitle}\\fi};
    \\node[anchor=north west,inner sep=0pt,text width=104mm,align=left] at ([xshift=48mm,yshift=-7mm]current page.west) {\\insertauthor\\par\\medskip{\\small\\color{amMuted}\\insertinstitute\\par\\smallskip\\insertdate}};
  \\end{tikzpicture}}

\\newtheorem{definition}{定義}
\\newtheorem{axiom}[definition]{公理}
\\newtheorem{proposition}[definition]{命題}
\\newtheorem{lemma}[definition]{補題}
\\newtheorem{theorem}[definition]{定理}
\\newtheorem{corollary}[definition]{系}
\\newtheorem{remark}[definition]{注意}
\\renewcommand{\\proofname}{証明}
\\renewcommand{\\figurename}{図}
\\renewcommand{\\tablename}{表}

\\title{${title}}
\\author{著者名}
\\institute{所属・学会名}
\\date{発表日}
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
  slides: {name: 'SLIDES', desc: '学会発表のスライド（16:9・Amadeus の配色）', body: (e, t) => slides(e, t) + `
\\begin{document}
\\begin{frame}[plain]
  \\titlepage
\\end{frame}

\\begin{frame}{発表の流れ}
  \\tableofcontents
\\end{frame}

\\section{問い}
\\begin{frame}{この発表が答える問い}
  \\begin{alertblock}{問い}
    発表で答える問いを一文で書く。
  \\end{alertblock}
  \\begin{itemize}
    \\item なぜ問題になるのかを書く。
    \\item どこまでを扱うのかを書く。
  \\end{itemize}
\\end{frame}

\\begin{frame}{先行研究の立場}
  \\begin{columns}[T,onlytextwidth]
    \\begin{column}{0.48\\textwidth}
      \\begin{exampleblock}{立場A}
        要点を書く\\cite{sample}。
      \\end{exampleblock}
    \\end{column}
    \\begin{column}{0.48\\textwidth}
      \\begin{exampleblock}{立場B}
        要点を書く。
      \\end{exampleblock}
    \\end{column}
  \\end{columns}
  \\bigskip
  二つの立場に残る\\alert{共通の難点}を一文で書く。
\\end{frame}

\\section{論証}
\\begin{frame}{用語と主張}
  \\begin{definition}[用語]\\label{def:term}
    出発点になる用語を定義する。
  \\end{definition}
  \\begin{proposition}\\label{prop:main}
    中心となる主張を書く。
  \\end{proposition}
\\end{frame}

\\begin{frame}{論証の筋道}
  \\begin{enumerate}
    \\item 第一の前提を書く。
    \\pause
    \\item 第二の前提を書く。
    \\pause
    \\item 定義\\ref{def:term}から、命題\\ref{prop:main}を導く。
  \\end{enumerate}
\\end{frame}

\\section{反論と応答}
\\begin{frame}{想定される反論}
  \\begin{exampleblock}{反論}
    もっとも強い反論を書く。
  \\end{exampleblock}
  \\pause
  \\begin{block}{応答}
    その反論への答えを書く。
  \\end{block}
\\end{frame}

\\section{結論}
\\begin{frame}{結論}
  \\begin{itemize}
    \\item 問いへの答えを書く。
    \\item 残る課題を書く。
  \\end{itemize}
\\end{frame}

\\begin{frame}{参考文献}
  \\begin{thebibliography}{99}
    \\bibitem{sample} 著者名『書名』出版社、2026年。
  \\end{thebibliography}
\\end{frame}

\\appendix
\\begin{frame}{補足資料}
  質疑で使う資料を置く。
\\end{frame}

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
