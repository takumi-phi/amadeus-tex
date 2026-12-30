// LaTeX の構文解析（DOMにもKaTeXにも依存しない純粋関数）。
// parse(source) → {meta, nodes, outline, labels, bib, macros, diags, …}
// 目的は「書いている途中の文書を、番号・相互参照つきで読める形にする」ことと、組む前に分かる誤りを行番号つきで知らせること。
// TeX の完全な再現ではない。最終的な組版は .tex を LuaLaTeX／upLaTeX に通して作る。

const CJK = /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u3000-\u30FF]/;
const MATH_ENVS = ['equation', 'align', 'gather', 'multline', 'displaymath', 'math', 'eqnarray', 'alignat', 'flalign'];
const SECTIONS = {part: -1, chapter: 0, section: 1, subsection: 2, subsubsection: 3, paragraph: 4, subparagraph: 5};
const FONT_CMDS = {textbf: 'b', emph: 'em', textit: 'em', textsl: 'em', texttt: 'tt', textsc: 'sc', underline: 'u', textgt: 'b', textrm: 'span', textmd: 'span', textnormal: 'span', textsf: 'sf', textmc: 'span', mbox: 'span', hbox: 'span', text: 'span', textsuperscript: 'sup', textsubscript: 'sub', kenten: 'kenten'};
const FONT_DECLS = {bfseries: 'b', bf: 'b', itshape: 'em', it: 'em', em: 'em', ttfamily: 'tt', tt: 'tt', scshape: 'sc', gtfamily: 'b', sffamily: 'sf'};
// 表示に影響しない命令：引数の数だけ読み飛ばす（値は {} の個数。[] は常に読み飛ばす）
const SKIP = {noindent: 0, indent: 0, centering: 0, raggedright: 0, raggedleft: 0, clearpage: 0, newpage: 0, cleardoublepage: 0, pagebreak: 0, nopagebreak: 0, linebreak: 0, sloppy: 0, fussy: 0, par: 0,
  smallskip: 0, medskip: 0, bigskip: 0, vfill: 0, hfill: 0, relax: 0, null: 0, protect: 0, normalfont: 0, rmfamily: 0, mcfamily: 0, mdseries: 0, upshape: 0, selectfont: 0, makeatletter: 0, makeatother: 0,
  tiny: 0, scriptsize: 0, footnotesize: 0, small: 0, normalsize: 0, large: 0, Large: 0, LARGE: 0, huge: 0, Huge: 0, leavevmode: 0, frenchspacing: 0, allowdisplaybreaks: 0, qedhere: 0, sloppypar: 0,
  vspace: 1, hspace: 1, pagestyle: 1, thispagestyle: 1, pagenumbering: 1, bibliographystyle: 1, nocite: 1, index: 1, phantomsection: 0, theoremstyle: 1, usetikzlibrary: 1, hypersetup: 1, geometry: 1, graphicspath: 1, input: 1, include: 1,
  setlength: 2, addtolength: 2, addcontentsline: 3, markboth: 2, markright: 1, linespread: 1, enlargethispage: 1, captionsetup: 1, allowbreak: 0, columnbreak: 0};
const BEAMER_SKIP = {usetheme: 1, usecolortheme: 1, usefonttheme: 1, useinnertheme: 1, useoutertheme: 1, setbeamerfont: 2, setbeamersize: 1, setbeamercovered: 1, setbeameroption: 1, setbeamertemplate: 2, defbeamertemplate: 2, addtobeamertemplate: 3, beamertemplatenavigationsymbolsempty: 0, usebeamerfont: 1, usebeamercolor: 1, usebeamertemplate: 1, logo: 1, titlegraphic: 1, subject: 1, keywords: 1, note: 1, pause: 0, AtBeginSection: 1, AtBeginSubsection: 1, transfade: 0, hypertarget: 2, vspace: 1};
const CHARS = {LaTeX: 'LaTeX', TeX: 'TeX', LuaLaTeX: 'LuaLaTeX', ldots: '…', dots: '…', textellipsis: '…', S: '§', P: '¶', copyright: '©', textbackslash: '\\', textasciitilde: '~', textasciicircum: '^', textbar: '|', textless: '<', textgreater: '>',
  quad: '\u2003', qquad: '\u2003\u2003', ss: 'ß', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', o: 'ø', O: 'Ø', aa: 'å', AA: 'Å', l: 'ł', L: 'Ł', i: 'ı', j: 'ȷ', textendash: '–', textemdash: '—', textquoteleft: '‘', textquoteright: '’',
  textquotedblleft: '“', textquotedblright: '”', guillemotleft: '«', guillemotright: '»', pounds: '£', textregistered: '®', texttrademark: '™', textdegree: '°', textbullet: '•', dag: '†', ddag: '‡', thinspace: '\u2009', space: ' ', slash: '/', enspace: '\u2002'};
const SYMS = {'%': '%', '&': '&', '#': '#', '$': '$', '_': '_', '{': '{', '}': '}', ' ': ' ', '\n': ' ', ',': '\u2009', ';': '\u2005', ':': '\u2005', '!': '', '-': '', '/': '', '@': ''};
const ACCENTS = {"'": '\u0301', '`': '\u0300', '^': '\u0302', '"': '\u0308', '~': '\u0303', '=': '\u0304', '.': '\u0307', c: '\u0327', v: '\u030C', u: '\u0306', H: '\u030B', k: '\u0328', r: '\u030A', d: '\u0323', b: '\u0331'};
// 使っているのに読み込んでいないと、TeX で必ず止まる命令とパッケージ
const NEEDS = [
  [/\\(mathbb|mathfrak|square|Box|Diamond|lozenge|blacksquare|vDash|Vdash|Vvdash|nvdash|nvDash|nVdash|nVDash|nexists|varnothing|leqslant|geqslant|therefore|because|trianglelefteq|upharpoonright|rightsquigarrow|leadsto|complement|curlyvee|preccurlyeq|succcurlyeq)(?![a-zA-Z])/, 'amssymb', ['amssymb', 'unicode-math', 'newtxmath']],
  [/\\(text|eqref|DeclareMathOperator|numberwithin|dfrac|tfrac|binom|operatorname|xrightarrow|tag|implies)(?![a-zA-Z])|\\begin\{(align|gather|multline|split|cases|pmatrix|bmatrix|aligned|gathered|alignat|flalign)\*?\}/, 'amsmath', ['amsmath', 'mathtools', 'empheq']],
  [/\\begin\{proof\}|\\newtheorem\*|\\theoremstyle/, 'amsthm', ['amsthm', 'ntheorem']],
  [/\\includegraphics/, 'graphicx', ['graphicx']],
  [/\\(ruby|kenten)(?![a-zA-Z])/, 'pxrubrica', ['pxrubrica', 'luatexja-ruby', 'okumacro']],
  [/\\href(?![a-zA-Z])/, 'hyperref', ['hyperref']],
  [/\\url(?![a-zA-Z])/, 'url', ['url', 'hyperref', 'xurl']],
  [/\\(toprule|midrule|bottomrule)(?![a-zA-Z])/, 'booktabs', ['booktabs']],
  [/\\begin\{tikzpicture\}/, 'tikz', ['tikz', 'tikz-cd', 'pgfplots']],
  [/\\mathscr(?![a-zA-Z])/, 'mathrsfs', ['mathrsfs', 'unicode-math']],
  [/\\(coloneqq|eqqcolon|coloneq|prescript|DeclarePairedDelimiter)(?![a-zA-Z])/, 'mathtools', ['mathtools']],
  [/\\begin\{(enumerate|itemize)\}\s*\[[^\]]*(label|leftmargin|itemsep)\s*=/, 'enumitem', ['enumitem']],
  [/\\(textcolor|color)(?![a-zA-Z])/, 'xcolor', ['xcolor', 'color', 'tikz']],
];

const alpha = (n, up) => { let s = ''; while (n > 0) { n--; s = String.fromCharCode((up ? 65 : 97) + n % 26) + s; n = Math.floor(n / 26); } return s; };
const roman = n => { let s = ''; for (const [v, r] of [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]) while (n >= v) { s += r; n -= v; } return s; };

// \verb の範囲。\verb の後の空白（改行は1つまで）は読み飛ばし、区切りは同じ行で閉じる。閉じていなければ null（後続の行を隠さない）
export function verbSpan(src, i) {
  const m = /\\verb\*?[ \t]*(?:\n[ \t]*)?([^a-zA-Z*\s])/y; m.lastIndex = i; const w = m.exec(src);
  if (!w) return undefined;
  const a = m.lastIndex, e = src.indexOf(w[1], a), nl = src.indexOf('\n', a);
  return e < 0 || (nl >= 0 && nl < e) ? null : {a, e};
}
const VERB_ENV = /\\begin[ \t]*(?:\n[ \t]*)?\{(verbatim\*?|lstlisting|comment)\}/y;

// コメントを NUL で埋める（長さを変えない＝位置がそのまま行番号に使える）。行末のコメントは改行ごと消えるのが TeX の規則
export function maskComments(src) {
  const out = src.split('');
  for (let i = 0; i < src.length; i++) {
    if (src[i] === '\\') {
      VERB_ENV.lastIndex = i; const m = VERB_ENV.exec(src);
      if (m) { const e = src.indexOf('\\end{' + m[1] + '}', VERB_ENV.lastIndex); if (e < 0) break; i = e + 4; continue; }
      const w = verbSpan(src, i);
      if (w) { i = w.e; continue; }
      i++; continue;
    }
    if (src[i] === '%') { while (i < src.length && src[i] !== '\n') out[i++] = '\0'; if (i < src.length) out[i] = '\0'; }
  }
  return out.join('');
}

// 逐語部分（\verb・verbatim・lstlisting・comment の中身）を空白で埋める（長さは変えない）。パッケージの点検で例示を数えないため
export function maskVerbatim(src) {
  const out = src.split('');
  for (let i = 0; i < src.length; i++) {
    if (src[i] !== '\\') continue;
    VERB_ENV.lastIndex = i; const m = VERB_ENV.exec(src);
    if (m) { const a = VERB_ENV.lastIndex, e = src.indexOf('\\end{' + m[1] + '}', a); const z = e < 0 ? src.length : e; for (let k = a; k < z; k++) if (out[k] !== '\n') out[k] = ' '; if (e < 0) break; i = e + 4; continue; }
    const w = verbSpan(src, i);
    if (w) { for (let k = w.a; k < w.e; k++) out[k] = ' '; i = w.e; continue; }
  }
  return out.join('');
}

class Parser {
  constructor(src, st, {start = 0, end = src.length, line = 0, depth = 0} = {}) { Object.assign(this, {s: src, st, i: start, end, fixed: line, depth}); }
  line(p = this.i) { return this.fixed || this.st.lineOf(p); }
  diag(sev, msg, line = this.line()) { this.st.diag(sev, msg, line); }
  sub(start, end) { return new Parser(this.s, this.st, {start, end, line: this.fixed, depth: this.depth}); }
  ws() { while (this.i < this.end && /[\s\0]/.test(this.s[this.i])) this.i++; }
  // 空行をまたがない空白飛ばし
  ws1() { let nl = 0, j = this.i; while (j < this.end && /[\s\0]/.test(this.s[j])) { if (this.s[j] === '\n' && ++nl > 1) return; j++; } this.i = j; }
  // 位置 p の開き括弧に対応する閉じ括弧の位置。なければ -1
  match(p, open = '{', close = '}') {
    let d = 0;
    for (let j = p; j < this.end; j++) {
      const c = this.s[j];
      if (c === '\\') { j++; continue; }
      if (open !== '{' && c === '{') { const e = this.match(j); if (e < 0) return -1; j = e; continue; }
      if (c === open) d++; else if (c === close && --d === 0) return j;
    }
    return -1;
  }
  // {…} を読み、範囲 [start, end] を返す。括弧がなければ1文字か1命令
  arg(name = '') {
    this.ws1();
    if (this.s[this.i] !== '{') {
      if (this.i >= this.end || this.s[this.i] === '\n') { if (name) this.diag('error', '\\' + name + ' の引数 {…} がない'); return [this.i, this.i]; }
      const a = this.i, m = /\\[a-zA-Z]+|\\[^]|[^]/y; m.lastIndex = a; m.exec(this.s); this.i = Math.min(m.lastIndex, this.end); return [a, this.i];
    }
    const e = this.match(this.i);
    if (e < 0) { this.diag('error', '波括弧 { が閉じられていない' + (name ? '（\\' + name + '）' : '')); const a = this.i + 1; this.i = this.paraEnd(a); return [a, this.i]; }
    const r = [this.i + 1, e]; this.i = e + 1; return r;
  }
  opt() {
    const save = this.i; this.ws1();
    if (this.s[this.i] !== '[') { this.i = save; return null; }
    const e = this.match(this.i, '[', ']');
    if (e < 0) { this.i = save; return null; }
    const r = [this.i + 1, e]; this.i = e + 1; return r;
  }
  str([a, b]) { return this.s.slice(a, b).replace(/\0/g, ''); }
  strArg(n) { return this.str(this.arg(n)).trim(); }
  paraEnd(p) { const m = /\n[ \t]*\n/g; m.lastIndex = p; const r = m.exec(this.s); return Math.min(r ? r.index : this.end, this.end); }
  inner(range) { return range ? this.sub(...range).run() : []; }

  // stop: 閉じるべき環境名
  run(stop = null, openLine = 0) {
    const out = []; let buf = '', bufLine = 0;
    const flush = () => { if (buf) { out.push({t: 'text', v: tidy(buf), line: bufLine}); buf = ''; } };
    const put = s => { if (!buf) bufLine = this.line(); buf += s; };
    const push = n => { flush(); if (n) { n.line ||= this.line(); out.push(n); } };
    while (this.i < this.end) {
      const c = this.s[this.i];
      if (c === '\0') { this.i++; continue; }
      if (c === '\n') {
        const m = /\n[ \t]*\n[\s\0]*/y; m.lastIndex = this.i; const r = m.exec(this.s);
        if (r) { push({t: 'par'}); this.i = Math.min(m.lastIndex, this.end); } else { put('\n'); this.i++; }
        continue;
      }
      if (c === '$') { push(this.dollar()); continue; }
      if (c === '~') { put('\u00A0'); this.i++; continue; }
      if (c === '{') {
        const e = this.match(this.i);
        if (e < 0) { this.diag('error', '波括弧 { が閉じられていない'); this.i++; continue; }
        const kids = this.sub(this.i + 1, e).run(); this.i = e + 1;
        if (kids.length) push({t: 'span', c: kids}); continue;
      }
      if (c === '}') { this.diag('error', '対応する { がない }'); this.i++; continue; }
      if (c === '&') { this.diag('error', '本文中の & は \\& と書く（表・数式の外では使えない）'); put('&'); this.i++; continue; }
      if (c === '#') { this.diag('error', '本文中の # は \\# と書く'); put('#'); this.i++; continue; }
      if (c === '_' || c === '^') { this.diag('error', '本文中の ' + c + ' は数式の外では使えない（$…$ で囲むか \\' + c + ' と書く）'); put(c); this.i++; continue; }
      if (c === '-' && this.s.startsWith('---', this.i)) { put('—'); this.i += 3; continue; }
      if (c === '-' && this.s.startsWith('--', this.i)) { put('–'); this.i += 2; continue; }
      if (c === '`') { const d = this.s[this.i + 1] === '`'; put(d ? '“' : '‘'); this.i += d ? 2 : 1; continue; }
      if (c === "'") { const d = this.s[this.i + 1] === "'"; put(d ? '”' : '’'); this.i += d ? 2 : 1; continue; }
      if (c !== '\\') { put(c); this.i++; continue; }

      // ---- 命令 ----
      const at = this.i, line = this.line(), m = /\\([a-zA-Z]+)(\*?)/y; m.lastIndex = at; const r = m.exec(this.s);
      if (!r) {
        const ch = this.s[at + 1]; this.i += 2;
        if (ch === undefined) break;
        if (ch === '\\') { if (this.s[this.i] === '*') this.i++; this.opt(); push({t: 'br'}); }
        else if (ch === '(' || ch === '[') push(this.bracketMath(ch, line));
        else if (ch === ')' || ch === ']') this.diag('error', '対応する \\' + (ch === ')' ? '(' : '[') + ' がない \\' + ch, line);
        else if (ACCENTS[ch]) put(this.accent(ch));
        else if (ch in SYMS) put(SYMS[ch]);
        else put(ch);
        continue;
      }
      const name = r[1], star = !!r[2]; this.i = m.lastIndex;
      const eat = () => { while (this.i < this.end && /[ \t]/.test(this.s[this.i])) this.i++; }; // 命令直後の空白は消える
      if (name === 'end') {
        const env = this.strArg('end');
        if (env === stop) { flush(); this.closed = true; return out; }
        if (this.st.open.some(o => o.env === env)) { this.diag('error', '\\begin{' + stop + '}（' + this.st.where(openLine) + '）が \\end{' + env + '} の前に閉じられていない', line); this.i = at; flush(); return out; }
        this.diag('error', '対応する \\begin がない \\end{' + env + '}', line); continue;
      }
      if (name === 'begin') { const n = this.env(line); flush(); for (const x of n) { x.line ||= line; out.push(x); } continue; }
      if (this.st.macros[name] && !star) { flush(); out.push(...this.expand(name, line)); continue; }
      if (name === 'item') { this.diag('error', '\\item は itemize・enumerate などの中でだけ使える', line); continue; }
      if (name in SECTIONS) { push(this.section(name, star, line)); continue; }
      if (name in FONT_CMDS) { const kids = this.inner(this.arg(name)); push({t: FONT_CMDS[name], c: kids, line}); continue; }
      if (name in FONT_DECLS) { eat(); flush(); const rest = this.run(stop, openLine); out.push({t: FONT_DECLS[name], c: rest, line}); return out; }
      if (name in CHARS) { if (star) this.i--; eat(); if (this.s.startsWith('{}', this.i)) this.i += 2; put(CHARS[name]); continue; }
      if (name.length === 1 && ACCENTS[name]) { put(this.accent(name)); continue; }
      if (name in SKIP) { eat(); this.opt(); for (let k = 0; k < SKIP[name]; k++) { this.opt(); this.arg(name); } if (name === 'input' || name === 'include') this.diag('info', '\\' + name + ' のファイルがない（OUTLINE の下で加えると紙面に出る）', line); if (name === 'par') push({t: 'par'}); else if (/^(newpage|clearpage|cleardoublepage|pagebreak)$/.test(name) && !this.st.deck) push({t: 'pb'}); continue; }
      if (this.st.deck && name in BEAMER_SKIP) { this.over(); for (let k = 0; k < BEAMER_SKIP[name]; k++) { this.opt(); if (k && !this.peek('{')) break; this.arg(name); } eat(); continue; }
      const h = (this.st.deck && this.beamer(name, line)) || this.command(name, star, line);
      if (h === undefined) {
        this.diag('info', '\\' + name + ' はプレビュー未対応（書き出した .tex ではそのまま残る）', line);
        push({t: 'unk', v: '\\' + name, line});
      } else if (h && h.t !== 'none') push(h);
    }
    flush();
    if (stop) this.diag('error', '\\begin{' + stop + '} が閉じられていない（\\end{' + stop + '} がない）', openLine);
    return out;
  }

  // ---- スライド（beamer） ----
  peek(c) { let j = this.i; while (j < this.end && /\s/.test(this.s[j])) j++; return this.s[j] === c; }
  over() { const m = /<[^<>\n]*>/y; m.lastIndex = this.i; const r = m.exec(this.s); if (r) this.i = m.lastIndex; return !!r; } // 段階表示の <1-> は読み飛ばす
  beamer(name, line) {
    const st = this.st;
    switch (name) {
      case 'titlepage': return {t: 'title', line};
      case 'subtitle': case 'institute': this.opt(); st.meta[name] = this.inner(this.arg(name)); return {t: 'none'};
      case 'frametitle': case 'framesubtitle': { this.over(); this.opt(); const c = this.inner(this.arg(name)); if (st.frame) { st.frame[name === 'frametitle' ? 'title' : 'sub'] = c; } return {t: 'none'}; }
      case 'alert': case 'structure': this.over(); return {t: 'span', cls: 's-' + name, c: this.inner(this.arg(name)), line};
      case 'only': case 'onslide': case 'uncover': case 'visible': case 'invisible': this.over(); return this.peek('{') ? {t: 'span', c: this.inner(this.arg(name)), line} : {t: 'none'};
      case 'column': this.opt(); this.arg(name); return {t: 'none'};
      case 'definecolor': { const n = this.strArg(name), m = this.strArg(name), v = this.strArg(name).trim(); if (m === 'HTML' && /^[0-9a-f]{6}$/i.test(v)) st.colors[n] = '#' + v; return {t: 'none'}; }
      case 'setbeamercolor': { if (this.peek('*')) this.i++; const n = this.strArg(name).trim(), v = this.strArg(name); for (const m of v.matchAll(/\b(fg|bg)\s*=\s*([a-zA-Z]\w*)(?=\s*(,|$))/g)) if (st.colors[m[2]]) st.scheme[n + '/' + m[1]] = st.colors[m[2]]; return {t: 'none'}; }
    }
  }
  frame(full, line) {
    const st = this.st, f = {t: 'frame', title: [], sub: [], line, n: ++st.frames, id: st.anchor(), from: st.footnotes.length}, at = st.outline.length;
    this.over(); this.opt(); this.opt(); if (this.s[this.i] === '{') { f.title = this.inner(this.arg(full)); if (this.s[this.i] === '{') f.sub = this.inner(this.arg(full)); }
    const save = st.frame; st.frame = f; st.outline.push({level: 6, text: '', num: '', line, id: f.id, slide: f.n}); const o = st.outline[at];
    st.open.push({env: full, line}); f.c = this.run(full, line); st.open.pop(); st.frame = save; f.to = st.footnotes.length;
    o.text = plain(f.title) || (f.c.some(n => n.t === 'title') ? '表紙' : ''); return f;
  }

  accent(ch) {
    const t = this.str(this.arg()).trim(), g = t.startsWith('\\') ? (t.slice(1) === 'i' ? 'i' : t.slice(1) === 'j' ? 'j' : CHARS[t.slice(1)] || '') : t;
    return ((g[0] || ' ') + ACCENTS[ch] + g.slice(1)).normalize('NFC');
  }

  expand(name, line) {
    const mac = this.st.macros[name], args = [];
    if (mac.opt != null) { const o = this.opt(); args.push(o ? this.str(o) : mac.opt); }
    while (args.length < mac.n) args.push(this.str(this.arg(name)));
    if (!mac.n) while (/[ \t]/.test(this.s[this.i] || '') && this.i < this.end) this.i++;
    if (this.depth > 20 || ++this.st.expansions > 5000) { if (!this.st.loop) { this.st.loop = true; this.diag('error', '\\' + name + ' の定義が自分自身を呼び続けている', line); } return []; }
    const body = mac.body.replace(/#(\d)/g, (_, d) => args[d - 1] ?? '');
    return new Parser(body, this.st, {line: this.fixed || line, depth: this.depth + 1}).run();
  }

  // ---- 数式 ----
  dollar() {
    const line = this.line(), dbl = this.s[this.i + 1] === '$', a = this.i + (dbl ? 2 : 1), lim = this.paraEnd(a);
    let j = a, d = 0;
    for (; j < lim; j++) { const c = this.s[j]; if (c === '\\') { j++; continue; } if (c === '{') d++; if (c === '}') d--; if (c === '$' && d <= 0) break; }
    if (j >= lim) { this.diag('error', (dbl ? '$$' : '$') + ' が閉じられていない', line); this.i = lim; return {t: 'math', tex: this.str([a, lim]), line, bad: true}; }
    const tex = this.str([a, j]); this.i = j + 1;
    if (dbl) { if (this.s[this.i] === '$') this.i++; else this.diag('error', '$$ が $ で閉じられている', line); return {t: 'dmath', tex, line}; }
    return {t: 'math', tex, line};
  }
  bracketMath(ch, line) {
    const close = ch === '(' ? '\\)' : '\\]', a = this.i; let e = this.s.indexOf(close, a);
    while (e > 0 && this.s[e - 1] === '\\' && this.s[e - 2] !== '\\') e = this.s.indexOf(close, e + 1);
    if (e < 0 || e > this.end) { this.diag('error', '\\' + ch + ' が ' + close + ' で閉じられていない', line); e = this.paraEnd(a); this.i = e; }
    else this.i = e + 2;
    return {t: ch === '(' ? 'math' : 'dmath', tex: this.str([a, e]), line};
  }
  mathEnv(env, star, line) {
    const full = env + (star ? '*' : ''), close = '\\end{' + full + '}';
    let e = this.s.indexOf(close, this.i);
    if (e < 0 || e > this.end) { this.diag('error', '\\begin{' + full + '} が閉じられていない（' + close + ' がない）', line); e = this.paraEnd(this.i); }
    const a = this.i; this.i = Math.min(e + (this.s.startsWith(close, e) ? close.length : 0), this.end);
    let body = this.str([a, e]);
    if (/\n[ \t]*\n/.test(body)) this.diag('error', '\\begin{' + full + '} の中に空行がある（TeX はここで止まる）', line);
    if (env === 'math') return {t: 'math', tex: body, line};
    if (env === 'eqnarray') { this.diag('warn', 'eqnarray は間隔が崩れるため align を使う', line); body = body.replace(/&\s*([^&]*?)\s*&/g, '&$1 '); env = 'align'; }
    let pre = ''; if (env === 'alignat') { const m = /^\s*\{(\d+)\}/.exec(body); if (m) { pre = m[0].trim(); body = body.slice(m[0].length); } }
    const numbered = !star && env !== 'displaymath';
    const multi = ['align', 'gather', 'alignat', 'flalign'].includes(env);
    const rows = multi ? splitTop(body, 'row') : [body];
    if (multi && rows.length > 1 && !rows[rows.length - 1].trim()) rows.pop();
    let id = '';
    const done = rows.map(row => {
      const keys = []; let tag = null;
      row = row.replace(/\\label\s*\{([^}]*)\}/g, (_, k) => { keys.push(k.trim()); return ''; });
      const tm = /\\tag\*?\s*\{([^}]*)\}/.exec(row); if (tm) { tag = tm[1]; row = row.replace(tm[0], ''); }
      const off = /\\(nonumber|notag)(?![a-zA-Z])/.test(row); row = row.replace(/\\(nonumber|notag)(?![a-zA-Z])/g, '');
      if (tag === null && numbered && !off) tag = this.st.step('equation');
      if (keys.length && tag === null) this.diag('warn', '番号の付かない数式に \\label{' + keys[0] + '} がある', line);
      for (const k of keys) this.st.label(k, tag ?? '??', 'eq', line, id ||= this.st.anchor());
      return row.trim() + (tag !== null ? '\\tag{' + tag + '}' : '');
    });
    let tex;
    if (multi) { const e2 = env === 'flalign' ? 'align' : env; tex = '\\begin{' + e2 + '*}' + pre + done.join('\\\\') + '\\end{' + e2 + '*}'; }
    else if (env === 'multline') { const t = /\\tag\{[^}]*\}$/.exec(done[0])?.[0] || ''; tex = '\\begin{gathered}' + done[0].slice(0, done[0].length - t.length) + '\\end{gathered}' + t; }
    else tex = done[0];
    return {t: 'dmath', tex, line, id};
  }

  // ---- 環境 ----
  env(line) {
    const full = this.strArg('begin'), star = full.endsWith('*'), env = star ? full.slice(0, -1) : full, st = this.st;
    if (MATH_ENVS.includes(env)) return [this.mathEnv(env, star, line)];
    if (['verbatim', 'lstlisting', 'comment', 'tikzpicture', 'tikzcd', 'filecontents'].includes(env)) {
      const close = '\\end{' + full + '}', e = this.s.indexOf(close, this.i), a = this.i;
      if (e < 0) { this.diag('error', '\\begin{' + full + '} が閉じられていない', line); this.i = this.end; return []; }
      this.i = e + close.length;
      if (env === 'comment' || env === 'filecontents') return [];
      if (env.startsWith('tikz')) { this.diag('info', 'TikZ の図はプレビューに出ない（.tex を組むと出る）', line); return [{t: 'box', v: 'TikZ の図（組版後に表示）'}]; }
      return [{t: 'verb', v: this.s.slice(a, e).replace(env === 'lstlisting' ? /^\[[^\]]*\]/ : /^/, '').replace(/^\n|\n$/g, '').replace(/\0/g, '')}];
    }
    const thm = st.theorems[full];
    if (st.deck && env === 'frame') return [this.frame(full, line)];
    if (st.deck) this.over();
    const body = () => { st.open.push({env: full, line}); const r = this.run(full, line); st.open.pop(); return r; };
    if (thm) {
      const note = this.inner(this.opt()), num = thm.star ? '' : st.step(thm.counter);
      st.target = {num, kind: 'thm', title: thm.title};
      const id = st.anchor(); st.target.id = id;
      return [{t: 'thm', title: thm.title, num, note, id, c: body(), line}];
    }
    if (env === 'proof') { const o = this.opt(); return [{t: 'proof', head: o ? this.inner(o) : [{t: 'text', v: st.word('proofname', 'Proof')}], c: body(), line}]; }
    if (['itemize', 'enumerate', 'description'].includes(env)) return [this.list(env, full, line)];
    if (env === 'tabular' || env === 'tabularx' || env === 'array' || env === 'longtable') {
      if (env === 'tabularx') this.arg();
      this.opt(); const spec = this.strArg(full), close = '\\end{' + full + '}'; let e = this.s.indexOf(close, this.i);
      if (e < 0 || e > this.end) { this.diag('error', '\\begin{' + full + '} が閉じられていない', line); e = this.end; }
      const node = this.table(spec, this.i, e, line); this.i = Math.min(e + close.length, this.end); return [node];
    }
    if (env === 'figure' || env === 'table' || env === 'wrapfigure') {
      this.opt(); const save = st.float; st.float = env === 'table' ? 'table' : 'figure'; const c = body(); st.float = save;
      return [{t: 'float', c, line}];
    }
    if (env === 'thebibliography') {
      this.arg(full); const items = []; st.open.push({env: full, line});
      const nodes = this.withItems('bibitem', full, line); st.open.pop();
      for (const it of nodes) { const n = st.bib.size + 1; if (st.bib.has(it.key)) this.diag('warn', '\\bibitem{' + it.key + '} が重複している', it.line); st.bib.set(it.key, {n: it.label || String(n), id: 'bib-' + n, line: it.line}); items.push({...it, n: it.label || n, id: 'bib-' + n}); }
      const title = st.word(st.book ? 'bibname' : 'refname', '参考文献'), level = st.book ? 0 : 1, id = st.anchor();
      if (!st.deck) st.outline.push({level, text: title, num: '', line, id}); // スライドでは見出しが付かない
      return [{t: 'bib', title: st.deck ? '' : title, level, items, line, id}];
    }
    if (st.deck && /^(block|alertblock|exampleblock)$/.test(env)) { const title = this.inner(this.arg(full)); return [{t: 'block', kind: env, title, c: body(), line}]; }
    if (st.deck && env === 'columns') { this.opt(); return [{t: 'div', cls: 'columns', c: body(), line}]; }
    if (st.deck && env === 'column') { this.opt(); const w = parseFloat(this.strArg(full)); return [{t: 'div', cls: 'column', w: w > 0 && w <= 1 ? w : 0, c: body(), line}]; }
    if (env === 'abstract') return [{t: 'abstract', title: st.word('abstractname', '概要'), c: body(), line}];
    if (['quote', 'quotation', 'verse', 'center', 'flushright', 'flushleft', 'document', 'small', 'footnotesize', 'minipage', 'multicols', 'screen', 'itembox', 'titlepage', 'spacing', 'framed'].includes(env)) {
      if (env === 'minipage') { this.opt(); this.arg(); } if (env === 'multicols' || env === 'spacing') this.arg(); if (env === 'itembox') { this.opt(); this.arg(); }
      return [{t: 'div', cls: env === 'quotation' || env === 'verse' ? 'quote' : env, c: body(), line}];
    }
    this.diag(/^(frame|block)$/.test(env) ? 'info' : 'warn', '環境 ' + full + ' は定義が見つからない（\\newtheorem で定義するか、パッケージの環境ならプレビューだけが未対応）', line);
    return [{t: 'div', cls: 'unknown-env', c: body(), line}];
  }

  // \item（または \bibitem）で区切って読む。入れ子の環境の中の \item は数えない
  withItems(cmd, full, line) {
    const items = [], close = '\\end{' + full + '}'; let d = 0, j = this.i, cur = null, end = -1;
    const re = /\\(begin|end)\{([^}]*)\}|\\(bibitem|item)(?![a-zA-Z])|\\[^]/g; re.lastIndex = j;
    for (let m; (m = re.exec(this.s)) && m.index < this.end;) {
      if (m[1] === 'begin') { d++; if (/^(verbatim|lstlisting)/.test(m[2])) { const e = this.s.indexOf('\\end{' + m[2] + '}', m.index); if (e > 0) re.lastIndex = e; } }
      else if (m[1] === 'end') { if (d === 0) { if (cur) cur.b = m.index; end = m.index; if (m[2] !== full) this.diag('error', '\\begin{' + full + '}（' + this.st.where(line) + '）が \\end{' + m[2] + '} の前に閉じられていない', this.line(m.index)); else end += close.length; break; } d--; }
      else if (m[3] === cmd && d === 0) { if (cur) cur.b = m.index; else if (this.str([this.i, m.index]).trim()) this.diag('error', '最初の \\' + cmd + ' より前に文がある', line); if (this.st.deck) { const o = /\s*<[^<>\n]*>/y; o.lastIndex = re.lastIndex; if (o.test(this.s)) re.lastIndex = o.lastIndex; } cur = {a: re.lastIndex, b: this.end, line: this.line(m.index)}; items.push(cur); }
    }
    if (end < 0) { this.diag('error', '\\begin{' + full + '} が閉じられていない（' + close + ' がない）', line); end = this.end; }
    if (!items.length) this.diag('error', '\\begin{' + full + '} に \\' + cmd + ' がない', line);
    this.i = end;
    if (cmd === 'item') return items;
    return items.map(it => { const p = this.sub(it.a, it.b), o = p.opt(); return {label: o ? p.str(o) : '', key: p.strArg('bibitem'), c: p.run(), line: it.line}; });
  }
  list(env, full, line) {
    const o = this.opt(), st = this.st, lab = o && /label\s*=\s*(\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}|[^,]*)/.exec(this.str(o));
    const items = this.withItems('item', full, line); st.open.push({env: full, line});
    const isE = env === 'enumerate'; if (isE) st.enumDepth++;
    const lv = st.enumDepth; let n = 0; const prefix = st.enumPrefix;
    const out = items.map(it => {
      const p = this.sub(it.a, it.b), op = p.opt(); let mark = op ? p.inner(op) : null;
      if (isE && !op) {
        n++; let txt, ref, next;
        if (lab) { txt = lab[1].replace(/^\{|\}$/g, '').replace(/\\(arabic|roman|Roman|alph|Alph)\*/g, (_, k) => fmt(k, n)).replace(/\\(textup|textbf|textit|emph|upshape|bfseries)\s*/g, '').replace(/[{}]/g, ''); ref = txt; }
        else { const [l, r] = st.js() ? ['（', '）'] : ['(', ')']; txt = [n + '.', l + alpha(n) + r, roman(n) + '.', alpha(n, true) + '.'][lv - 1] || n + '.'; ref = prefix + [String(n), alpha(n), roman(n), alpha(n, true)][lv - 1]; next = lv === 2 ? prefix + l + alpha(n) + r : ref; }
        mark = [{t: 'text', v: txt}]; st.target = {num: ref, kind: 'item', id: st.anchor()};
        st.enumPrefix = next ?? ref;
      }
      const id = isE && !op ? st.target.id : '';
      const c = p.run(); st.enumPrefix = prefix;
      return {mark, c, id, line: it.line};
    });
    if (isE) st.enumDepth--; st.open.pop();
    return {t: 'list', kind: env, items: out, line};
  }
  table(spec, a, b, line) {
    const cols = []; const clean = spec.replace(/[@!><]\{[^}]*\}/g, '').replace(/\*\{(\d+)\}\{([^}]*)\}/g, (_, n, c) => c.repeat(Math.min(+n, 40)));
    for (const m of clean.matchAll(/([lcrXS])|[pmb]\{[^}]*\}/g)) cols.push(m[1] === 'c' ? 'center' : m[1] === 'r' ? 'right' : 'left');
    const rows = []; let p = a, rule = false;
    const text = this.s.slice(a, b);
    for (const r of splitTop(text, 'row', true)) {
      let off = p + r.at, src = r.v, top = rule; rule = false;
      const hm = /^[\s\0]*(\\(hline|toprule|midrule|bottomrule|endhead|endfirsthead|cline\{[^}]*\}|cmidrule(\([^)]*\))?\{[^}]*\})[\s\0]*)+/.exec(src);
      if (hm) { top = true; off += hm[0].length; src = src.slice(hm[0].length); }
      if (!src.replace(/[\s\0]/g, '')) { if (top) rule = true; continue; }
      const cells = splitTop(src, 'cell', true).map(c => {
        const q = this.sub(off + c.at, off + c.at + c.v.length); q.ws();
        const mc = /^\\multicolumn/.exec(q.s.slice(q.i, q.i + 12)); let span = 1, align = null;
        if (mc) { q.i += 12; span = Math.min(+q.strArg('multicolumn') || 1, 40); align = {c: 'center', r: 'right'}[q.strArg('multicolumn').replace(/[^lcr]/g, '')] || 'left'; return {span, align, c: q.inner(q.arg('multicolumn'))}; }
        return {span, align, c: q.run()};
      });
      const w = cells.reduce((s, c) => s + c.span, 0);
      if (cols.length && w > cols.length) this.diag('error', '表の列が多すぎる（指定 ' + cols.length + ' 列に対し ' + w + ' 列）', this.line(off));
      rows.push({top, cells});
    }
    return {t: 'table', cols, rows, bottom: rule, line};
  }

  // ---- 個別の命令。undefined を返すと未対応、null は何も表示しない ----
  section(name, star, line) {
    const level = SECTIONS[name], st = this.st; const o = this.opt(); void o;
    if (!level && st.cls && !st.book) this.diag('error', '\\chapter は ' + st.cls + ' では使えない（ltjsbook・jsbook などの本のクラスで使う）', line);
    const c = this.inner(this.arg(name)); let num = '';
    if (!star && level <= 3 && (level < 0 || level <= st.depth) && (level || st.mainmatter)) { num = st.stepSection(level); st.target = {num, kind: level < 0 ? 'part' : level ? 'sec' : 'chap'}; }
    const id = st.anchor(); if (num) st.target.id = id;
    const no = st.headNum(level, num);
    st.outline.push({level, text: plain(c), num: no, line, id});
    return {t: 'sec', level, num: no, c, id, line};
  }
  command(name, star, line) {
    const st = this.st;
    switch (name) {
      case 'documentclass': {
        const o = this.opt(); st.cls = this.strArg(name);
        st.book = /(book|report)$/.test(st.cls) || (st.cls === 'jlreq' && !!o && /(^|,)\s*(book|report)\s*(,|$)/.test(this.str(o)));
        { const os = o ? this.str(o) : '', p = /(?:^|,)\s*(a4|a5|b5|letter)paper/.exec(os)?.[1] || 'a4'; st.page = {size: p === 'b5' && st.js() ? 'JIS-B5' : p === 'letter' ? 'letter' : p.toUpperCase(), pt: +/(?:^|,)\s*(\d+)pt/.exec(os)?.[1] || 10}; }
        if (st.cls === 'beamer') {
          const os = o ? this.str(o) : ''; st.deck = {ar: {169: 16 / 9, 1610: 16 / 10, 149: 14 / 9, 141: 1.41, 54: 5 / 4, 32: 3 / 2}[/aspectratio=(\d+)/.exec(os)?.[1]] || 4 / 3, pt: +/(?:^|,)\s*(\d+)pt/.exec(os)?.[1] || 11};
          for (const p of ['amsmath', 'amssymb', 'amsthm', 'graphicx', 'hyperref', 'xcolor']) st.packages.add(p);
          if (!/notheorems/.test(os)) for (const [k, t] of Object.entries({theorem: 'Theorem', corollary: 'Corollary', fact: 'Fact', lemma: 'Lemma', problem: 'Problem', solution: 'Solution', definition: 'Definition', definitions: 'Definitions', example: 'Example', examples: 'Examples'})) { st.theorems[k] = {title: t, counter: 'theorem', star: false}; st.counters.theorem = 0; }
        }
        if (st.book) { st.depth = st.cls === 'jlreq' ? 3 : 2; for (const k of ['equation', 'figure', 'table']) { st.within[k] = 'chapter'; st.soft.add(k); } }
        return null;
      }
      case 'frontmatter': case 'backmatter': st.mainmatter = false; return null;
      case 'mainmatter': st.mainmatter = true; return null;
      case 'setcounter': case 'addtocounter': {
        const k = this.strArg(name), v = parseInt(this.strArg(name), 10); if (Number.isNaN(v)) return null;
        if (k === 'secnumdepth') st.depth = name === 'setcounter' ? v : st.depth + v;
        else if (k in st.counters) st.counters[k] = name === 'setcounter' ? v : st.counters[k] + v;
        return null;
      }
      case 'usepackage': case 'RequirePackage': { this.opt(); for (const p of this.strArg(name).split(',')) st.packages.add(p.trim()); return null; }
      case 'title': case 'author': case 'date': { this.opt(); st.meta[name] = this.inner(this.arg(name)); return null; }
      case 'thanks': { const c = this.inner(this.arg(name)); const n = st.footnotes.push(c); st.fnNo.push(n - st.fnBase); return {t: 'fn', n, no: n - st.fnBase}; }
      case 'and': return {t: 'text', v: '　'};
      case 'maketitle': if (!st.meta.title) this.diag('warn', '\\maketitle の前に \\title{…} がない', line); return {t: 'title', line};
      case 'tableofcontents': return {t: 'toc', line};
      case 'appendix': if (st.deck) return null; st.appendix = true; st.counters.section = 0; if (st.book) st.counters.chapter = 0; return null;
      case 'today': return {t: 'text', v: new Date().toLocaleDateString('ja-JP', {year: 'numeric', month: 'long', day: 'numeric'})};
      case 'newcommand': case 'renewcommand': case 'providecommand': case 'DeclareRobustCommand': {
        const n = this.strArg(name).replace(/^\\/, ''), k = this.opt(), d = this.opt(), body = this.str(this.arg(name));
        if (name === 'newcommand' && (st.macros[n] || n in CHARS || n in FONT_CMDS || n in SKIP)) this.diag('error', '\\' + n + ' はすでに定義されている（\\renewcommand を使う）', line);
        st.macros[n] = {n: k ? +this.str(k) || 0 : 0, opt: d ? this.str(d) : null, body}; return null;
      }
      case 'DeclareMathOperator': { const n = this.strArg(name).replace(/^\\/, ''), b = this.str(this.arg(name)); st.macros[n] = {n: 0, opt: null, body: '\\operatorname' + (star ? '*' : '') + '{' + b + '}', math: true}; return null; }
      case 'newtheorem': {
        const env = this.strArg(name), shared = this.opt(), title = this.str(this.arg(name)), within = this.opt();
        if (st.theorems[env]) this.diag('error', '定理環境 ' + env + ' はすでに定義されている', line);
        const share = shared && this.str(shared).trim();
        if (share && !st.theorems[share] && !(share in st.counters)) this.diag('error', '定理環境 ' + env + ' が共有するカウンタ ' + share + ' がない', line);
        const counter = share ? st.theorems[share]?.counter || share : env;
        if (!share) { st.counters[counter] = 0; if (within) st.within[counter] = this.str(within).trim(); }
        st.theorems[env] = {title, counter, star}; return null;
      }
      case 'numberwithin': { const a = this.strArg(name), b = this.strArg(name); st.within[a] = b; st.soft.delete(a); return null; }
      case 'label': { const k = this.strArg(name), t = st.target; if (!t) this.diag('warn', '\\label{' + k + '} の対象になる番号がない', line); st.label(k, t?.num ?? '??', t?.kind, line, t?.id); return null; }
      case 'ref': case 'eqref': case 'autoref': case 'cref': case 'Cref': case 'pageref': { const k = this.strArg(name); st.refs.push({key: k, line}); return {t: 'ref', key: k, paren: name === 'eqref', page: name === 'pageref', auto: /ref$/.test(name) && ['autoref', 'cref', 'Cref'].includes(name), line}; }
      case 'cite': case 'citep': case 'citet': case 'parencite': case 'textcite': case 'autocite': {
        const o = this.opt(), o2 = this.opt(), keys = this.strArg(name).split(',').map(s => s.trim()).filter(Boolean);
        for (const k of keys) st.cites.push({key: k, line});
        return {t: 'cite', keys, note: this.inner(o2 || o), line};
      }
      case 'bibliography': case 'addbibresource': case 'printbibliography': this.opt(); if (name !== 'printbibliography') this.arg(name); st.extBib = true; if (name === 'addbibresource') return null; return {t: 'box', v: '参考文献（.bib は組版時に読み込まれる。プレビューには出ない）'};
      case 'footnote': { this.opt(); const n = st.footnotes.push(null), no = n - st.fnBase; st.fnNo.push(no); st.footnotes[n - 1] = this.inner(this.arg(name)); return {t: 'fn', n, no, line}; }
      case 'caption': { this.opt(); const f = st.float; if (!f) { this.diag('error', '\\caption は figure・table の中でだけ使える', line); this.arg(name); return null; }
        const num = star ? '' : st.step(f); st.target = {num, kind: f, id: st.anchor()}; return {t: 'caption', head: st.word(f + 'name', f === 'table' ? '表' : '図') + num, c: this.inner(this.arg(name)), id: st.target.id, line}; }
      case 'includegraphics': { this.opt(); return {t: 'box', v: '画像：' + this.strArg(name), line}; }
      case 'ruby': { this.opt(); const a = this.inner(this.arg(name)), b = this.str(this.arg(name)).replace(/\|/g, ''); return {t: 'ruby', c: a, rt: b, line}; }
      case 'url': return {t: 'tt', c: [{t: 'text', v: this.strArg(name)}], line};
      case 'href': { this.arg(name); return {t: 'span', c: this.inner(this.arg(name)), line}; }
      case 'textcolor': { this.opt(); this.arg(name); return {t: 'span', c: this.inner(this.arg(name)), line}; }
      case 'color': { this.opt(); this.arg(name); return null; }
      case 'verb': { const r = /[ \t]*(?:\n[ \t]*)?/y; r.lastIndex = this.i; r.exec(this.s); const j = r.lastIndex, d = this.s[j], e = this.s.indexOf(d, j + 1), nl = this.s.indexOf('\n', j + 1); if (!d || /[a-zA-Z*\s]/.test(d) || e < 0 || e > this.end || (nl >= 0 && nl < e)) { this.diag('error', '\\verb が閉じられていない', line); return null; } const v = this.s.slice(j + 1, e); this.i = e + 1; return {t: 'tt', c: [{t: 'text', v}], line}; }
      case 'qed': return {t: 'text', v: '□'};
      case 'hrule': case 'hrulefill': return {t: 'rule'};
      case 'rule': this.opt(); this.arg(name); this.arg(name); return null;
      case 'def': case 'let': { this.diag('info', '\\' + name + ' はプレビューで解釈しない（\\newcommand を使う）', line); const m = /\\[a-zA-Z]+[^{\n]*/y; m.lastIndex = this.i; m.exec(this.s); this.i = m.lastIndex || this.i; if (name === 'def') this.arg(name); return null; }
    }
    return undefined;
  }
}

const fmt = (k, n) => k === 'arabic' ? String(n) : k === 'roman' ? roman(n) : k === 'Roman' ? roman(n).toUpperCase() : alpha(n, k === 'Alph');
// 改行の扱い：和文の直後の改行は空白にならない（pTeX・LuaTeX-ja と同じ）
function tidy(s) { return s.replace(/[ \t]*\n[ \t]*/g, (m, at) => at > 0 && CJK.test(s[at - 1]) ? '' : ' ').replace(/[ \t]+/g, ' '); }
// \\（行）または &（セル）で区切る。波括弧・入れ子の環境の中は見ない
export function splitTop(s, by, pos = false) {
  const out = []; let d = 0, e = 0, a = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\') {
      if (s.startsWith('\\begin{', i)) { e++; i += 6; d++; continue; }
      if (s.startsWith('\\end{', i)) { e--; i += 4; d++; continue; }
      if (by === 'row' && s[i + 1] === '\\' && d === 0 && e === 0) { out.push({v: s.slice(a, i), at: a}); i++; const m = /\*?(\s*\[[^\]]*\])?/y; m.lastIndex = i + 1; m.exec(s); a = m.lastIndex; i = a - 1; continue; }
      i++; continue;
    }
    if (c === '{') d++; else if (c === '}') d--;
    else if (by === 'cell' && c === '&' && d === 0 && e === 0) { out.push({v: s.slice(a, i), at: a}); a = i + 1; }
  }
  out.push({v: s.slice(a), at: a});
  return pos ? out : out.map(o => o.v);
}
export function plain(nodes) {
  let s = '';
  for (const n of nodes || []) {
    if (n.t === 'text') s += n.v;
    else if (n.t === 'math' || n.t === 'dmath') s += n.tex;
    else if (n.t === 'list') s += n.items.map(i => plain(i.c)).join('');
    else if (n.t === 'table') s += n.rows.map(r => r.cells.map(c => plain(c.c)).join('')).join('');
    else if (n.t !== 'bib' && n.c) s += plain(n.c);
  }
  return s;
}
// 字数：数式・参考文献・空白を除いた本文の文字数
export function countChars(nodes) {
  let k = 0;
  for (const n of nodes || []) {
    if (n.t === 'text') k += [...n.v.replace(/\s/g, '')].length;
    else if (n.t === 'list') for (const i of n.items) k += countChars(i.c);
    else if (n.t === 'table') for (const r of n.rows) for (const c of r.cells) k += countChars(c.c);
    else if (n.t !== 'bib' && n.t !== 'caption' && n.c) k += countChars(n.c);
  }
  return k;
}

// where：行番号の見せ方（複数のファイルをつないだ原稿では、元のファイル名と行にする）
export function parse(source, {where = n => n + '行'} = {}) {
  const starts = [0]; for (let i = 0; i < source.length; i++) if (source[i] === '\n') starts.push(i + 1);
  const lineOf = p => { let a = 0, b = starts.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (starts[m] <= p) a = m; else b = m - 1; } return a + 1; };
  const seen = new Set();
  const st = {
    lineOf, where, diags: [], meta: {}, macros: Object.create(null), theorems: Object.create(null), packages: new Set(), counters: {part: 0, chapter: 0, section: 0, subsection: 0, subsubsection: 0, equation: 0, figure: 0, table: 0}, within: {},
    labels: new Map(), refs: [], cites: [], bib: new Map(), footnotes: [], fnNo: [], fnBase: 0, outline: [], open: [], target: null, float: null, enumDepth: 0, enumPrefix: '', anchors: 0, expansions: 0, extBib: false, cls: '', appendix: false,
    page: {size: 'A4', pt: 10}, // PDF にするときの用紙と字の大きさ
    deck: null, frame: null, frames: 0, colors: Object.create(null), scheme: Object.create(null), // スライド（beamer）
    book: false, depth: 3, mainmatter: true, soft: new Set(), // book：章のあるクラス　depth：番号を付ける深さ　soft：章が 0 の間は章番号を付けないカウンタ
    diag(sev, msg, line) { const k = sev + line + msg; if (!seen.has(k)) { seen.add(k); this.diags.push({sev, msg, line}); } },
    anchor() { return 'a' + ++this.anchors; },
    js() { return /^(lt|bx)?js/.test(this.cls); }, // 和文の標準クラスは付録と二段目の番号の形が違う
    secNum(level) {
      if (level < 0) return roman(this.counters.part).toUpperCase();
      const c = this.counters, top = this.book ? 0 : 1, ns = [c.chapter, c.section, c.subsection, c.subsubsection].slice(top, level + 1);
      if (this.appendix && ns.length) ns[0] = (level === 1 && !this.book && this.js() ? '付録' : '') + alpha(ns[0], true);
      return ns.join('.');
    },
    // 見出しに出す形。参照の番号（\ref）は飾りのない num のまま
    headNum(level, num) {
      if (!num || level > 0) return num;
      const ja = /^(lt|bx)?js|^(ltj|ltjt|u?[jt])(book|report|article)$|^jlreq$/.test(this.cls);
      if (level < 0) return ja ? this.word('prepartname', '第') + num + this.word('postpartname', '部') : 'Part ' + num;
      if (this.appendix) return this.word('appendixname', ja ? '付録' : 'Appendix ') + num;
      return ja ? this.word('prechaptername', '第') + num + this.word('postchaptername', '章') : this.word('chaptername', 'Chapter') + ' ' + num;
    },
    reset(parent) { for (const [k, w] of Object.entries(this.within)) if (w === parent) { this.counters[k] = 0; this.reset(k); } },
    stepSection(level) {
      const c = this.counters; if (level < 0) { c.part++; this.reset('part'); return this.secNum(level); }
      const names = ['chapter', 'section', 'subsection', 'subsubsection']; c[names[level]]++;
      for (let i = level + 1; i < 4; i++) { c[names[i]] = 0; this.reset(names[i]); }
      this.reset(names[level]); if (!level) this.fnBase = this.footnotes.length; // 脚注の番号は章ごと
      return this.secNum(level);
    },
    step(name) { this.counters[name] = (this.counters[name] || 0) + 1; this.reset(name); return this.num(name); },
    num(name, hop = 0) {
      const w = this.within[name], lv = {part: -1, chapter: 0, section: 1, subsection: 2, subsubsection: 3}[w], bare = w === 'chapter' && this.soft.has(name) && !this.counters.chapter;
      const pre = bare ? '' : lv != null ? this.secNum(lv) + '.' : w && hop < 5 ? this.num(w, hop + 1) + '.' : '';
      return pre + (this.counters[name] || 0);
    },
    label(k, num, kind, line, id) { if (this.labels.has(k)) this.diag('error', '\\label{' + k + '} が重複している（最初は ' + this.where(this.labels.get(k).line) + '）', line); else this.labels.set(k, {num, kind, line, id}); },
    word(name, dflt) { return this.macros[name]?.body ?? dflt; },
  };
  const s = maskComments(source), bd = s.indexOf('\\begin{document}');
  let nodes;
  if (bd < 0) {
    st.diag('error', '\\begin{document} がない', 1);
    nodes = new Parser(s, st).run();
  } else {
    new Parser(s, st, {end: bd}).run();
    const a = bd + 16; let e = s.indexOf('\\end{document}', a);
    if (e < 0) { st.diag('error', '\\end{document} がない', lineOf(source.length)); e = s.length; }
    nodes = new Parser(s, st, {start: a, end: e}).run();
    if (!st.cls) st.diag('error', '\\documentclass がない', 1);
  }
  // 数式の中の \ref も参照として数える（\text{…\ref{…}}）
  const inMath = /\\(?:eq)?ref\s*\{([^}]*)\}/g;
  (function walk(ns) { for (const n of ns || []) { if (n.t === 'math' || n.t === 'dmath') for (const m of n.tex.matchAll(inMath)) st.refs.push({key: m[1].trim(), line: n.line}); for (const k of [n.c, n.note, n.head]) if (Array.isArray(k)) walk(k); n.items?.forEach?.(i => walk(i.c)); n.rows?.forEach?.(r => r.cells.forEach(c => walk(c.c))); } })(nodes);
  for (const r of st.refs) if (!st.labels.has(r.key)) st.diag('error', '参照先 \\label{' + r.key + '} がない', r.line);
  for (const c of st.cites) if (!st.bib.has(c.key)) st.diag(st.extBib ? 'info' : 'error', st.extBib ? '\\cite{' + c.key + '} は .bib 側で確認する' : '文献 \\bibitem{' + c.key + '} がない', c.line);
  const cited = new Set(st.cites.map(c => c.key)); for (const [k, b] of st.bib) if (!cited.has(k)) st.diag('info', '文献 ' + k + ' は本文で引用されていない', b.line);
  const sv = bd >= 0 ? maskVerbatim(s) : s;
  if (bd >= 0) for (const [re, pkg, ok] of NEEDS) { const m = re.exec(sv); if (m && !ok.some(p => st.packages.has(p))) st.diag('error', '\\usepackage{' + pkg + '} が必要（' + m[0].slice(0, 24) + '）', lineOf(m.index)); }
  const macros = {}; for (const [k, m] of Object.entries(st.macros)) if (m.opt == null) macros['\\' + k] = m.body;
  st.diags.sort((a, b) => a.line - b.line);
  return {meta: st.meta, nodes, outline: st.outline, labels: st.labels, bib: st.bib, footnotes: st.footnotes, fnNo: st.fnNo, macros, theorems: st.theorems, packages: st.packages, cls: st.cls, book: st.book, deck: st.deck, page: st.page, scheme: st.scheme, diags: st.diags, chars: countChars(nodes) + st.footnotes.reduce((k, f) => k + countChars(f), 0)};
}
