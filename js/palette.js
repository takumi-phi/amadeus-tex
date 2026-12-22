// 挿入部品。| は挿入後のカーソル位置、選択中の文字があればそこに入る。4つ目が 'book'（章のあるクラス）・'deck'（スライド）のものは、その文書でだけ出す
export const BLOCKS = [
  ['スライド', '\\begin{frame}{|}\n  \n\\end{frame}\n', 1, 'deck'], ['囲み', '\\begin{block}{|}\n  \n\\end{block}\n', 1, 'deck'], ['囲み（強調）', '\\begin{alertblock}{|}\n  \n\\end{alertblock}\n', 1, 'deck'],
  ['2段組', '\\begin{columns}[T,onlytextwidth]\n  \\begin{column}{0.48\\textwidth}\n    |\n  \\end{column}\n  \\begin{column}{0.48\\textwidth}\n    \n  \\end{column}\n\\end{columns}\n', 1, 'deck'], ['段階表示', '\\pause\n', 1, 'deck'], ['強調色', '\\alert{|}', 0, 'deck'],
  ['章', '\\chapter{|}\n', 1, 'book'], ['節', '\\section{|}\n', 1], ['小節', '\\subsection{|}\n', 1], ['段落見出し', '\\paragraph{|}\n', 1],
  ['定義', '\\begin{definition}[]\\label{def:}\n  |\n\\end{definition}\n', 1], ['公理', '\\begin{axiom}\\label{ax:}\n  |\n\\end{axiom}\n', 1],
  ['命題', '\\begin{proposition}\\label{prop:}\n  |\n\\end{proposition}\n', 1], ['補題', '\\begin{lemma}\\label{lem:}\n  |\n\\end{lemma}\n', 1],
  ['定理', '\\begin{theorem}\\label{thm:}\n  |\n\\end{theorem}\n', 1], ['証明', '\\begin{proof}\n  |\n\\end{proof}\n', 1],
  ['文中の数式', '$|$'], ['数式（番号なし）', '\\[\n  |\n\\]\n', 1], ['数式（番号つき）', '\\begin{equation}\\label{eq:}\n  |\n\\end{equation}\n', 1],
  ['数式（位置揃え）', '\\begin{align}\n  | &= \\\\\n  &= \n\\end{align}\n', 1],
  ['箇条書き', '\\begin{itemize}\n  \\item |\n\\end{itemize}\n', 1], ['番号つき箇条書き', '\\begin{enumerate}\n  \\item |\n\\end{enumerate}\n', 1],
  ['引用', '\\begin{quote}\n  |\n\\end{quote}\n', 1], ['脚注', '\\footnote{|}'], ['強調', '\\emph{|}'], ['太字', '\\textbf{|}'], ['ルビ', '\\ruby[g]{|}{}'],
  ['表', '\\begin{table}[htbp]\n  \\centering\n  \\caption{|}\\label{tab:}\n  \\begin{tabular}{ll}\n    \\toprule\n    項目 & 内容 \\\\\n    \\midrule\n     &  \\\\\n    \\bottomrule\n  \\end{tabular}\n\\end{table}\n', 1],
  ['図', '\\begin{figure}[htbp]\n  \\centering\n  \\includegraphics[width=0.8\\linewidth]{|}\n  \\caption{}\\label{fig:}\n\\end{figure}\n', 1],
];
export const SYMBOLS = {
  '論理': ['\\neg', '\\land', '\\lor', '\\to', '\\leftrightarrow', '\\implies', '\\iff', '\\forall', '\\exists', '\\nexists', '\\bot', '\\top', '\\vdash', '\\nvdash', '\\models', '\\nvDash', '\\Vdash', '\\Box', '\\Diamond', '\\therefore', '\\because', '\\equiv'],
  '集合・関係': ['\\in', '\\notin', '\\ni', '\\subset', '\\subseteq', '\\supseteq', '\\cup', '\\cap', '\\setminus', '\\varnothing', '\\times', '\\mathcal{P}', '\\langle', '\\rangle', '\\mid', '\\sim', '\\cong', '\\simeq', '\\approx', '\\neq', '\\leq', '\\geq', '\\prec', '\\preceq', '\\succ', '\\ll'],
  'ギリシャ': ['\\alpha', '\\beta', '\\gamma', '\\delta', '\\varepsilon', '\\zeta', '\\eta', '\\theta', '\\iota', '\\kappa', '\\lambda', '\\mu', '\\nu', '\\xi', '\\pi', '\\rho', '\\sigma', '\\tau', '\\varphi', '\\chi', '\\psi', '\\omega', '\\Gamma', '\\Delta', '\\Theta', '\\Lambda', '\\Xi', '\\Pi', '\\Sigma', '\\Phi', '\\Psi', '\\Omega'],
  '矢印・演算': ['\\rightarrow', '\\Rightarrow', '\\mapsto', '\\hookrightarrow', '\\rightsquigarrow', '\\uparrow', '\\downarrow', '\\circ', '\\cdot', '\\otimes', '\\oplus', '\\wedge', '\\vee', '\\pm', '\\infty', '\\partial', '\\nabla', '\\ldots', '\\cdots', '\\ast', '\\star', '\\dagger'],
  '構造': [['x^{□}', '^{|}'], ['x_{□}', '_{|}'], ['\\frac{a}{b}', '\\frac{|}{}'], ['\\sqrt{x}', '\\sqrt{|}'], ['\\sum_{i}^{n}', '\\sum_{|}^{}'], ['\\prod_{i}^{n}', '\\prod_{|}^{}'], ['\\int_{a}^{b}', '\\int_{|}^{}'], ['\\lim_{n}', '\\lim_{| \\to \\infty}'], ['\\overline{x}', '\\overline{|}'], ['\\hat{x}', '\\hat{|}'], ['\\left(x\\right)', '\\left(|\\right)'], ['\\mathbb{N}', '\\mathbb{|}'], ['\\mathcal{F}', '\\mathcal{|}'], ['\\mathfrak{A}', '\\mathfrak{|}'], ['\\mathrm{d}', '\\mathrm{|}'], ['\\text{文}', '\\text{|}'], ['\\binom{n}{k}', '\\binom{|}{}'], ['\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}', '\\begin{pmatrix} | & \\\\ & \\end{pmatrix}'], ['\\begin{cases}a\\\\b\\end{cases}', '\\begin{cases} | & \\\\ & \\end{cases}']],
};
